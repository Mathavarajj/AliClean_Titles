import { createServerFn } from "@tanstack/react-start";

export const getPaddleConfig = createServerFn({ method: "GET" }).handler(async () => {
  const token = process.env.PADDLE_CLIENT_TOKEN ?? "";
  const envRaw = (process.env.PADDLE_ENVIRONMENT ?? "sandbox").toLowerCase();
  const environment: "sandbox" | "production" =
    envRaw === "production" || envRaw === "live" ? "production" : "sandbox";
  const priceIds = {
    starter: process.env.PADDLE_PRICE_STARTER ?? "",
    pro: process.env.PADDLE_PRICE_PRO ?? "",
    premium: process.env.PADDLE_PRICE_PREMIUM ?? "",
  };
  return { token, environment, priceIds };
});
