import type { SelectClient } from "@repo/database/schema";
import type { EmailBrand } from "../../common/email/brand";
import { ApiError } from "../../common/errors/api-error";
import { emailService } from "../../common/email/email.service";
import { generateToken, hashToken, safeEqual } from "../../common/utils/crypto";
import { notifySecurityEvent } from "../../common/utils/discord";
import { runSafely } from "../../common/utils/safe-async";
import { clientRepository } from "./client.repository";
import type { RegisterClientInput, UpdateClientInput } from "./oidc.dto";

export const clientService = {
  /**
   * Registers an app. The raw secret is returned ONCE; only its SHA-256 hash is stored,
   * so a database leak does not hand out working client secrets.
   */
  async register(developer: { id: string; email: string }, input: RegisterClientInput) {
    const duplicate = await clientRepository.findDuplicate(developer.id, input.displayName, input.redirectUri);
    if (duplicate) {
      if (duplicate.displayName === input.displayName) {
        throw ApiError.conflict("An application with this name already exists.");
      }
      throw ApiError.conflict("An application with this redirect URI already exists.");
    }

    const clientId = generateToken(16).rawToken;
    const { rawToken: clientSecret, hashedToken } = generateToken(32);

    const client = await clientRepository.create({
      developerId: developer.id,
      clientId,
      clientSecret: hashedToken,
      displayName: input.displayName,
      applicationUrl: input.applicationUrl,
      redirectUri: input.redirectUri,
      ...(input.allowedIdps !== undefined && { allowedIdps: input.allowedIdps }),
      ...(input.logoUrl && { logoUrl: input.logoUrl }),
      ...(input.brandColor && { brandColor: input.brandColor }),
      ...(input.emailFromName && { emailFromName: input.emailFromName }),
    });

    void runSafely(
      "App registered email",
      emailService.sendDeveloperAppRegisteredEmail(developer.email, client.displayName, client.clientId),
    );

    notifySecurityEvent({
      title: "OIDC developer app registered",
      level: "info",
      fields: [
        { name: "App Name", value: client.displayName, inline: true },
        { name: "Client ID", value: client.clientId, inline: true },
        { name: "Developer", value: developer.email, inline: true },
      ],
    });

    return {
      clientId: client.clientId,
      clientSecret,
      displayName: client.displayName,
      applicationUrl: client.applicationUrl,
      redirectUri: client.redirectUri,
    };
  },

  list: (developerId: string) => clientRepository.listByDeveloper(developerId),

  async update(clientId: string, developerId: string, input: UpdateClientInput): Promise<void> {
    const client = await clientRepository.findOwned(clientId, developerId);
    if (!client) throw ApiError.notFound("Client not found or you don't have permission to update it.");

    const roles = input.roles ?? client.roles;
    if (input.defaultRole && !roles.includes(input.defaultRole)) {
      throw ApiError.badRequest("The default role must be one of the app's roles.");
    }
    // A default that stops being a role is dropped
    const defaultRole =
      input.defaultRole !== undefined
        ? input.defaultRole
        : client.defaultRole && !roles.includes(client.defaultRole)
          ? null
          : undefined;

    await clientRepository.update(client.id, {
      ...(input.roles !== undefined && { roles: input.roles }),
      ...(defaultRole !== undefined && { defaultRole }),
      ...(input.postLogoutRedirectUris !== undefined && { postLogoutRedirectUris: input.postLogoutRedirectUris }),
      ...(input.displayName && { displayName: input.displayName }),
      ...(input.applicationUrl && { applicationUrl: input.applicationUrl }),
      ...(input.redirectUri && { redirectUri: input.redirectUri }),
      ...(input.allowedIdps !== undefined && { allowedIdps: input.allowedIdps }),
      ...(input.logoUrl && { logoUrl: input.logoUrl }),
      ...(input.brandColor && { brandColor: input.brandColor }),
      ...(input.emailFromName && { emailFromName: input.emailFromName }),
    });
  },

  async remove(clientId: string, developerId: string): Promise<void> {
    const client = await clientRepository.findOwned(clientId, developerId);
    if (!client) throw ApiError.notFound("Client not found or you don't have permission to delete it.");
    await clientRepository.delete(client.id);
  },

  /** Authorization requests must name a registered client and its EXACT registered redirect URI. */
  async verifyForAuthorization(clientId: string, redirectUri: string): Promise<SelectClient> {
    const client = await clientRepository.findByClientId(clientId);
    if (!client) throw ApiError.notFound("Client not found");
    if (client.redirectUri !== redirectUri) throw ApiError.badRequest("Invalid redirect uri");
    return client;
  },

  /** The app's identity for emails. Needs the Application URL: links in the emails point there. */
  brandOf(client: SelectClient): EmailBrand | undefined {
    if (!client.applicationUrl) return undefined;
    return {
      name: client.displayName,
      url: client.applicationUrl.replace(/\/+$/, ""),
      logoUrl: client.logoUrl ?? null,
      color: client.brandColor ?? null,
      fromName: client.emailFromName || client.displayName,
      isApp: true,
    };
  },

  /**
   * The app's brand, but only for a user who has signed up / signed in to it. Anyone can register an app
   * with any name and URL, so without this check an app could send ZenAuth-sent mail (with links to its own
   * domain) to arbitrary people.
   */
  async brandForUser(client: SelectClient, userId: string): Promise<EmailBrand | undefined> {
    const brand = this.brandOf(client);
    if (!brand) return undefined;
    return (await clientRepository.hasConsent(userId, client.clientId)) ? brand : undefined;
  },

  /** Constant-time check of a presented secret against the stored hash. */
  isSecretValid(client: SelectClient, presentedSecret: string): boolean {
    return safeEqual(hashToken(presentedSecret), client.clientSecret);
  },
};
