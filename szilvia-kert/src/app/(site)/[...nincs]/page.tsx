import { notFound } from "next/navigation";

/** Minden ismeretlen cím a webhely keretében (fejléc, lábléc) jelenítse meg a 404-oldalt. */
export default function CatchAll() {
  notFound();
}
