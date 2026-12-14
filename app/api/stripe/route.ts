import { clearCart } from "@/app/lib/cart";
import prisma from "@/app/lib/db";
import { stripe } from "@/app/lib/stripe";
import { headers } from "next/headers";

export async function POST(req: Request) {
  const body = await req.text();
  const signature = headers().get("Stripe-Signature");
  const webhookSecret = process.env.STRIPE_SECRET_WEBHOOK;

  if (!signature || !webhookSecret) {
    return new Response("Missing Stripe webhook signature or secret", {
      status: 400,
    });
  }

  let event;

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error: unknown) {
    console.error("Stripe webhook verification error:", error);
    return new Response("Webhook Error", { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;

      if (session.metadata?.orderId) {
        await prisma.order.update({
          where: {
            id: session.metadata.orderId,
          },
          data: {
            amount: session.amount_total ?? 0,
            status: session.status ?? "complete",
            userId: session.metadata?.userId,
          },
        });
      }

      if (session.metadata?.userId) {
        await clearCart(session.metadata.userId);
      }

      break;
    }
    default: {
      console.log("Unhandled Stripe event:", event.type);
    }
  }

  return new Response(null, { status: 200 });
}
