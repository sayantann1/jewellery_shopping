import Link from "next/link";
import { NavbarLinks } from "./NavbarLinks";
import { getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
import { ShoppingBagIcon } from "lucide-react";
import { UserDropdown } from "./UserDropdown";
import { Button } from "@/components/ui/button";
import {
  LoginLink,
  RegisterLink,
} from "@kinde-oss/kinde-auth-nextjs/components";
import { getCart } from "@/app/lib/cart";
import { Cart } from "@/app/lib/interfaces";

export async function Navbar() {
  let user: Awaited<ReturnType<ReturnType<typeof getKindeServerSession>["getUser"]>> = null;

  try {
    const { getUser } = getKindeServerSession();
    user = await getUser();
  } catch (error) {
    console.error("Failed to fetch Kinde user in Navbar:", error);
  }

  let cart: Cart | null = null;
  if (user?.id) {
    try {
      cart = await getCart(user.id);
    } catch (error) {
      console.error("Failed to fetch cart in Navbar:", error);
    }
  }

  const total =
    cart?.items?.reduce((sum, item) => sum + item.quantity, 0) || 0;

  return (
    <nav className="w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between bg-white">
      <div className="max-w-7xl flex items-center justify-between mx-auto w-full">
        <div className="flex items-center">
          <Link href="/">
            <h1 className="text-black font-bold text-xl lg:text-3xl">
              Jewelzz
            </h1>
          </Link>
          <NavbarLinks />
        </div>

        <div className="flex items-center">
          {user ? (
            <>
              <Link href="/bag" className="group p-2 flex items-center mr-2">
                <ShoppingBagIcon className="h-6 w-6 text-gray-400 group-hover:text-gray-500" />
                <span className="ml-2 text-sm font-medium text-gray-700 group-hover:text-gray-800">
                  {total}
                </span>
              </Link>

              <UserDropdown
                email={user.email ?? ""}
                name={user.given_name ?? "User"}
                userImage={`https://avatar.vercel.sh/${user.given_name ?? "user"}`}
              />
            </>
          ) : (
            <div className="hidden md:flex md:flex-1 md:items-center md:justify-end md:space-x-2">
              <Button variant="ghost" asChild>
                <LoginLink>Sign in</LoginLink>
              </Button>
              <span className="h-6 w-px bg-gray-200"></span>
              <Button variant="ghost" asChild>
                <RegisterLink>Create Account</RegisterLink>
              </Button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
