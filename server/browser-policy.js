// Embedding is opt-in. A parent must be one exact HTTPS origin.
export function browserPolicy(appUrl, parent) {
  const secure = appUrl.startsWith("https:");
  const cookie = { httpOnly: true, secure, sameSite: "lax" };
  if (!parent) {
    return {
      cookie,
      sessionCookie: cookie,
      helmetOptions: secure
        ? {}
        : {
            strictTransportSecurity: false,
            contentSecurityPolicy: {
              directives: { upgradeInsecureRequests: null },
            },
          },
    };
  }
  const origin = new URL(parent);
  if (
    !secure ||
    origin.protocol !== "https:" ||
    origin.origin !== parent ||
    parent.includes("*")
  ) {
    throw Error(
      "Embedding requires HTTPS APP_URL and one exact HTTPS EMBED_ORIGIN",
    );
  }
  return {
    cookie,
    sessionCookie: { ...cookie, sameSite: "none", partitioned: true },
    helmetOptions: {
      contentSecurityPolicy: {
        directives: { frameAncestors: ["'self'", parent] },
      },
    },
  };
}
