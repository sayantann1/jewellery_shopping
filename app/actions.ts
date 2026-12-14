"use server";

import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { parseWithZod } from "@conform-to/zod";
import { bannerSchema, productSchema } from "./lib/zodSchemas";
import prisma from "./lib/db";
import { clearCart, getCart, setCart } from "./lib/cart";
import { Cart } from "./lib/interfaces";
import { revalidatePath, revalidateTag } from "next/cache";
import { stripe } from "./lib/stripe";
import Stripe from "stripe";

function getCallbackBaseUrl(): string {
  const raw =
    process.env.STRIPE_CALLBACK_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.KINDE_SITE_URL ||
    headers().get("origin") ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export async function createProduct(prevState: unknown, formData: FormData) {
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  if (!user || user.email !== String(process.env.ADMIN_EMAIL)) {
    return redirect("/");
  }

  const submission = parseWithZod(formData, {
    schema: productSchema,
  });

  if (submission.status !== "success") {
    return submission.reply();
  }

  const flattenUrls = submission.value.images.flatMap((urlString) =>
    urlString.split(",").map((url) => url.trim())
  );

  await prisma.product.create({
    data: {
      name: submission.value.name,
      description: submission.value.description,
      status: submission.value.status,
      price: submission.value.price,
      images: flattenUrls,
      category: submission.value.category,
      quantity: submission.value.quantity,
      isFeatured: submission.value.isFeatured === true,
    },
  });

  revalidateTag("products");
  redirect("/dashboard/products");
}

export async function editProduct(prevState: unknown, formData: FormData) {
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  if (!user || user.email !== String(process.env.ADMIN_EMAIL)) {
    return redirect("/");
  }

  const submission = parseWithZod(formData, {
    schema: productSchema,
  });

  if (submission.status !== "success") {
    return submission.reply();
  }

  const flattenUrls = submission.value.images.flatMap((urlString) =>
    urlString.split(",").map((url) => url.trim())
  );

  const productId = formData.get("productId") as string;
  await prisma.product.update({
    where: {
      id: productId,
    },
    data: {
      name: submission.value.name,
      description: submission.value.description,
      category: submission.value.category,
      price: submission.value.price,
      isFeatured: submission.value.isFeatured === true,
      status: submission.value.status,
      quantity: submission.value.quantity,
      images: flattenUrls,
    },
  });

  revalidateTag("products");
  redirect("/dashboard/products");
}

export async function deleteProduct(formData: FormData) {
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  if (!user || user.email !== String(process.env.ADMIN_EMAIL)) {
    return redirect("/");
  }

  const productId = formData.get("productId") as string;

  await prisma.ordersOnProducts.deleteMany({
    where: {
      productId,
    },
  });

  await prisma.product.delete({
    where: {
      id: productId,
    },
  });

  revalidateTag("products");
  redirect("/dashboard/products");
}

export async function createBanner(prevState: unknown, formData: FormData) {
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  if (!user || user.email !== String(process.env.ADMIN_EMAIL)) {
    return redirect("/");
  }

  const submission = parseWithZod(formData, {
    schema: bannerSchema,
  });

  if (submission.status !== "success") {
    return submission.reply();
  }

  await prisma.banner.create({
    data: {
      title: submission.value.title,
      imageString: submission.value.imageString,
    },
  });

  revalidateTag("banners");
  redirect("/dashboard/banner");
}

export async function deleteBanner(formData: FormData) {
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  if (!user || user.email !== String(process.env.ADMIN_EMAIL)) {
    return redirect("/");
  }

  await prisma.banner.delete({
    where: {
      id: formData.get("bannerId") as string,
    },
  });

  revalidateTag("banners");
  redirect("/dashboard/banner");
}

export async function addItem(productId: string) {
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  if (!user) {
    return redirect("/");
  }

  const cart: Cart | null = await getCart(user.id);

  const selectedProduct = await prisma.product.findUnique({
    select: {
      id: true,
      name: true,
      price: true,
      images: true,
    },
    where: {
      id: productId,
    },
  });

  if (!selectedProduct) {
    throw new Error("No product with this id");
  }

  const imageString = selectedProduct.images[0] ?? "";
  let myCart: Cart;

  if (!cart || !cart.items) {
    myCart = {
      userId: user.id,
      items: [
        {
          price: selectedProduct.price,
          id: selectedProduct.id,
          imageString,
          name: selectedProduct.name,
          quantity: 1,
        },
      ],
    };
  } else {
    let itemFound = false;

    const updatedItems = cart.items.map((item) => {
      if (item.id === productId) {
        itemFound = true;
        return { ...item, quantity: item.quantity + 1 };
      }
      return item;
    });

    if (!itemFound) {
      updatedItems.push({
        id: selectedProduct.id,
        imageString,
        name: selectedProduct.name,
        price: selectedProduct.price,
        quantity: 1,
      });
    }

    myCart = {
      userId: user.id,
      items: updatedItems,
    };
  }

  await setCart(user.id, myCart);

  revalidatePath("/", "layout");
}

export async function delItem(formData: FormData) {
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  if (!user) {
    return redirect("/");
  }

  const productId = formData.get("productId") as string;

  const cart: Cart | null = await getCart(user.id);

  if (cart && cart.items) {
    const remainingItems = cart.items.filter((item) => item.id !== productId);
    if (remainingItems.length === 0) {
      await clearCart(user.id);
    } else {
      await setCart(user.id, {
        userId: user.id,
        items: remainingItems,
      });
    }
  }

  revalidatePath("/bag");
  revalidatePath("/", "layout");
}

export async function checkOut() {
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  if (!user) {
    return redirect("/");
  }

  const cart: Cart | null = await getCart(user.id);

  if (!cart || !cart.items || cart.items.length === 0) {
    return redirect("/bag");
  }

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] =
    cart.items.map((item) => ({
      price_data: {
        currency: "usd",
        unit_amount: item.price * 100,
        product_data: {
          name: item.name,
          ...(item.imageString && item.imageString.startsWith("http")
            ? { images: [item.imageString] }
            : {}),
        },
      },
      quantity: item.quantity,
    }));

  const orderProducts = cart.items.map((i) => ({
    product: { connect: { id: i.id } },
  }));

  const amountTotal = cart.items.reduce(
    (sum, item) => sum + Number(item.price) * Number(item.quantity),
    0
  );

  const order = await prisma.order.create({
    data: {
      amount: amountTotal,
      status: "pending",
      products: { create: orderProducts },
      userId: user.id,
    },
  });

  const baseUrl = getCallbackBaseUrl();
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    success_url: `${baseUrl}/payment/success`,
    cancel_url: `${baseUrl}/payment/cancel`,
    metadata: {
      userId: user.id,
      orderId: order.id,
    },
  });

  await clearCart(user.id);

  if (!session.url) {
    throw new Error("Stripe checkout session did not return a redirect URL.");
  }

  return redirect(session.url);
}
