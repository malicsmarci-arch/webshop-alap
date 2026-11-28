import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { ProductCard } from "@/components/shop/product-card";
import { FavoriteButton } from "@/components/shop/favorite-button";
import { getCurrentUser } from "@/server/auth/session";
import { partnerContextOf } from "@/server/auth/guards";
import { myFavorites } from "@/server/services/account";

export const metadata = { title: "Kedvencek" };

export default async function FavoritesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/belepes?next=/fiokom/kedvencek");
  const favs = await myFavorites(user.id);
  const b2b = !!partnerContextOf(user);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Kedvencek</h1>
      {favs.length === 0 ? (
        <EmptyState title="Nincs még kedvence" description="A termékoldalakon a szív ikonnal mentheti el a kiszemelt termékeket." action={<ButtonLink href="/termekek">Termékek böngészése</ButtonLink>} />
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-3">
          {favs.filter((f) => f.product.status === "ACTIVE").map((f) => (
            <li key={f.id} className="relative">
              <ProductCard p={f.product} b2b={b2b} />
              <FavoriteButton productId={f.productId} initialFavorite variant="icon" className="absolute top-3 right-3" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
