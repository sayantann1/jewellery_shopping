import prisma from "@/app/lib/db";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
import { NextResponse } from "next/server";
import { unstable_noStore as noStore } from "next/cache";

export async function GET(req: Request) {
  noStore();
  const { getUser } = getKindeServerSession();
  const user = await getUser();

  const redirectBase =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.KINDE_SITE_URL ||
    new URL("/", req.url).toString();

  if (!user || !user.id) {
    return NextResponse.redirect(new URL("/", redirectBase));
  }

  let dbUser = await prisma.user.findUnique({
    where: {
      id: user.id,
    },
  });

  if (!dbUser) {
    dbUser = await prisma.user.create({
      data: {
        id: user.id,
        firstName: user.given_name ?? "",
        lastName: user.family_name ?? "",
        email: user.email ?? "",
        profileImage:
          user.picture ?? `https://avatar.vercel.sh/${user.given_name ?? "user"}`,
      },
    });
  }

  return NextResponse.redirect(new URL("/", redirectBase));
}
