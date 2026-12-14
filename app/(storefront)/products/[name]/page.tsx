import { ProductCard } from "@/app/components/storefront/ProductCard";
import prisma from "@/app/lib/db";
import { unstable_cache } from "next/cache";
import { notFound } from "next/navigation";

const CATEGORY_TITLES = {
  all: "All Products",
  diamond: "Diamond Products",
  silver: "Silver Products",
  gold: "Gold Products",
} as const;

type CategorySlug = keyof typeof CATEGORY_TITLES;

function isCategorySlug(value: string): value is CategorySlug {
  return value in CATEGORY_TITLES;
}

const getCachedCategoryProducts = unstable_cache(
  async (productCategory: CategorySlug) => {
    const data = await prisma.product.findMany({
      select: {
        name: true,
        images: true,
        price: true,
        id: true,
        description: true,
      },
      where: {
        status: "published",
        ...(productCategory === "all" ? {} : { category: productCategory }),
      },
    });

    return {
      title: CATEGORY_TITLES[productCategory],
      data,
    };
  },
  ["category-products"],
  { revalidate: 300, tags: ["products"] }
);

async function getData(productCategory: string) {
  if (!isCategorySlug(productCategory)) {
    return notFound();
  }

  return await getCachedCategoryProducts(productCategory);
}

export default async function CategoriesPage({
  params,
}: {
  params: { name: string };
}) {
  const { data, title } = await getData(params.name);
  return (
    <section>
      <h1 className="font-semibold text-3xl my-5 text-gray-800 ">{title}</h1>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {data.map((item) => (
          <ProductCard item={item} key={item.id} />
        ))}
      </div>
    </section>
  );
}
