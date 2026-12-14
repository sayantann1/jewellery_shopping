import prisma from "@/app/lib/db";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { unstable_cache } from "next/cache";
import Image from "next/image";

const getCachedBanners = unstable_cache(
  async () => {
    return await prisma.banner.findMany({
      orderBy: {
        createdAt: "desc",
      },
    });
  },
  ["hero-banners"],
  { revalidate: 300, tags: ["banners"] }
);

async function getData() {
  try {
    return await getCachedBanners();
  } catch (error) {
    console.error("Failed to load hero banners:", error);
    return [];
  }
}

export async function Hero() {
  const data = await getData();

  if (data.length === 0) {
    return null;
  }

  return (
    <Carousel>
      <CarouselContent>
        {data.map((item) => (
          <CarouselItem key={item.id}>
            <div className="relative h-[60vh] lg:h-[80vh]">
              <Image
                alt="Banner Image"
                src={item.imageString}
                fill
                className="object-cover w-full h-full rounded-xl"
              />
              <div className="absolute top-6 left-6 bg-opacity-75 bg-black text-white p-6 rounded-xl shadow-lg transition-transform hover:scale-105">
                <h1 className="text-xl lg:text-4xl font-bold">{item.title}</h1>
              </div>
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious className="ml-16" />
      <CarouselNext className="mr-16" />
    </Carousel>
  );
}
