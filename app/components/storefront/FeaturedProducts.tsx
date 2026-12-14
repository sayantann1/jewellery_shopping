import prisma from "@/app/lib/db";
import { LoadingProductCard, ProductCard } from "./ProductCard";
import { Suspense } from "react";
import { unstable_cache } from "next/cache";

const getCachedFeaturedProducts = unstable_cache(
  async () => {
    return await prisma.product.findMany({
      where: {
        status: "published",
        isFeatured: true,
      },
      select: {
        id: true,
        name: true,
        description: true,
        images: true,
        price: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 3,
    });
  },
  ["featured-products"],
  { revalidate: 300, tags: ["products"] }
);

async function getData() {
  try {
    const data = await getCachedFeaturedProducts();
    return { data, error: false };
  } catch (error) {
    console.error("Failed to load featured products:", error);
    return { data: [], error: true };
  }
}

export function FeaturedProducts() {
  return (
    <>
      <h2 className="text-2xl font-extrabold tracking-tight">Featured Items</h2>
      <Suspense fallback={<LoadingRows />}>
        <LoadFeaturedproducts />
      </Suspense>
    </>
  );
}

async function LoadFeaturedproducts() {
  const { data, error } = await getData();

  if (error) {
    return (
      <div className="mt-5 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        Featured products are temporarily unavailable while our catalog
        reconnects. Please refresh in a moment.
      </div>
    );
  }

  return (
    <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {data.map((item) => (
        <ProductCard key={item.id} item={item} />
      ))}
    </div>
  );
}

function LoadingRows() {
  return (
    <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
      <LoadingProductCard />
      <LoadingProductCard />
      <LoadingProductCard />
    </div>
  );
}
