import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { initializePaddle, type Paddle } from "@paddle/paddle-js";
import { useServerFn } from "@tanstack/react-start";
import { getPaddleConfig } from "./paddle-config.functions";

type CheckoutItem = { priceId: string; quantity?: number };
type OpenCheckoutOptions = {
  customerEmail?: string;
  customData?: Record<string, unknown>;
  successUrl?: string;
};

type PaddleContextValue = {
  paddle: Paddle | null;
  ready: boolean;
  error: string | null;
  openCheckout: (
    priceIdOrItems: string | CheckoutItem[],
    options?: OpenCheckoutOptions,
  ) => void;
};

const PaddleContext = createContext<PaddleContextValue | undefined>(undefined);

export function PaddleProvider({ children }: { children: ReactNode }) {
  const [paddle, setPaddle] = useState<Paddle | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initStarted = useRef(false);
  const fetchConfig = useServerFn(getPaddleConfig);

  useEffect(() => {
    if (initStarted.current) return;
    initStarted.current = true;

    let cancelled = false;
    (async () => {
      try {
        const { token, environment } = await fetchConfig();
        if (!token) {
          if (!cancelled) setError("Paddle client token not configured.");
          return;
        }
        const instance = await initializePaddle({ token, environment });
        if (cancelled) return;
        if (!instance) {
          setError("Failed to initialize Paddle.");
          return;
        }
        setPaddle(instance);
        setReady(true);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Paddle init failed");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fetchConfig]);

  const openCheckout = useCallback<PaddleContextValue["openCheckout"]>(
    (priceIdOrItems, options) => {
      if (!paddle) {
        console.warn("[Paddle] openCheckout called before initialization");
        return;
      }
      const items: CheckoutItem[] = Array.isArray(priceIdOrItems)
        ? priceIdOrItems
        : [{ priceId: priceIdOrItems, quantity: 1 }];

      paddle.Checkout.open({
        items: items.map((i) => ({ priceId: i.priceId, quantity: i.quantity ?? 1 })),
        customer: options?.customerEmail ? { email: options.customerEmail } : undefined,
        customData: options?.customData,
        settings: options?.successUrl ? { successUrl: options.successUrl } : undefined,
      });
    },
    [paddle],
  );

  return (
    <PaddleContext.Provider value={{ paddle, ready, error, openCheckout }}>
      {children}
    </PaddleContext.Provider>
  );
}

export function usePaddle() {
  const ctx = useContext(PaddleContext);
  if (!ctx) throw new Error("usePaddle must be used inside <PaddleProvider>");
  return ctx;
}
