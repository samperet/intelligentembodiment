declare module "web-push" {
  type Keys = { publicKey: string; privateKey: string };
  const webpush: {
    generateVAPIDKeys(): Keys;
    sendNotification(
      subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
      payload: string,
      options: {
        vapidDetails: Keys & { subject: string };
        urgency?: "very-low" | "low" | "normal" | "high";
        timeout?: number;
      },
    ): Promise<unknown>;
  };
  export default webpush;
}
