const authConfig = {
  providers: [
    {
      // Set CLERK_JWT_ISSUER_DOMAIN in your Convex Dashboard environment variables.
      // Example: https://your-app.clerk.accounts.dev
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};

export default authConfig;
