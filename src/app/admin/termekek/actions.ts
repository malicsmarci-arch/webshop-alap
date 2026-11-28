"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { boundedArray } from "@/lib/zod-bounded";
import { slugify } from "@/domain/catalog/admin-rules";
import { staffAction } from "@/server/services/admin/ops-action";
import { UserError } from "@/server/errors";
import { formObject, zBool, zFloat, zId, zInt, zNullDate, zNullInt, zNullText, zReqText } from "@/server/services/admin/ops-forms";
import {
  ACCESSORY_ROLES,
  addAccessoryLink,
  addDocument,
  addProductImage,
  deleteProductImage,
  updateProductImage,
  addVolumeTier,
  createProduct,
  deleteDocument,
  deleteVariant,
  deleteVolumeTier,
  removeAccessoryLink,
  saveVariant,
  setProductAttributes,
  updateProduct,
} from "@/server/services/admin/products";

const STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;
const SELL_UNITS = ["PIECE", "PACK", "SET"] as const;

const coreSchema = z.object({
  name: zReqText(160, "A terméknév kötelező."),
  slug: z.preprocess((v) => (typeof v === "string" ? slugify(v) : v), z.string().min(2, "Adjon meg URL-azonosítót (pl. keramia-bogre-kek).").max(80)),
  sku: z.preprocess((v) => (typeof v === "string" ? v.trim().toUpperCase() : v), z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,39}$/, "A cikkszám nagybetű, szám és kötőjel lehet (2–40 karakter).")),
  status: z.enum(STATUSES),
  categoryId: zId,
  brand: zNullText(80),
  shortDescription: zNullText(400),
  description: zNullText(8000),
  sellUnit: z.enum(SELL_UNITS),
  unitsPerPack: zInt(1, 1000),
  vatRate: zInt(0, 27),
  isDemo: zBool,
  sortOrder: zInt(0, 10000),
});

const revalidateProduct = (id?: string) => {
  revalidatePath("/admin/termekek");
  if (id) revalidatePath(`/admin/termekek/${id}`);
};

export async function createProductAction(_: unknown, form: FormData) {
  const res = await staffAction("products:write", async (u) => {
    const raw = formObject(form);
    const data = coreSchema.parse({ ...raw, slug: raw.slug || raw.name });
    return createProduct(u.id, data);
  });
  if (res.ok && res.data) {
    revalidateProduct();
    redirect(`/admin/termekek/${res.data.id}?uj=1`);
  }
  return res;
}

export async function updateProductCoreAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const raw = formObject(form);
    const id = zId.parse(raw.id);
    const data = coreSchema.parse(raw);
    await updateProduct(u.id, id, data);
    revalidateProduct(id);
  }, "Alapadatok mentve.");
}

const shippingSchema = z.object({
  weightGrams: zNullInt(1, 200_000),
  fragile: zBool,
});

export async function updateProductShippingAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const raw = formObject(form);
    const id = zId.parse(raw.id);
    await updateProduct(u.id, id, shippingSchema.parse(raw));
    revalidateProduct(id);
  }, "Szállítási adatok mentve.");
}

export async function updateProductSeoAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const raw = formObject(form);
    const id = zId.parse(raw.id);
    const data = z.object({ seoTitle: zNullText(70), seoDescription: zNullText(170) }).parse(raw);
    await updateProduct(u.id, id, data);
    revalidateProduct(id);
  }, "SEO-adatok mentve.");
}

export async function saveAttributesAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const id = zId.parse(form.get("id"));
    const rows = boundedArray(z.object({ key: z.string(), value: z.string() }), 60).parse(JSON.parse(String(form.get("rows") ?? "[]")));
    await setProductAttributes(u.id, id, rows);
    revalidateProduct(id);
  }, "Jellemzők mentve.");
}

const variantSchema = z.object({
  sku: z.preprocess((v) => (typeof v === "string" ? v.trim().toUpperCase() : v), z.string().regex(/^[A-Z0-9][A-Z0-9-]{1,47}$/, "A változat-cikkszám nagybetű, szám és kötőjel lehet.")),
  name: zReqText(160, "A változat neve kötelező."),
  colorHex: z.preprocess((v) => (v === "" ? null : v), z.string().regex(/^#[0-9a-fA-F]{6}$/, "Színkód #RRGGBB formában.").nullable()),
  priceNet: zInt(0, 10_000_000),
  compareAtNet: zNullInt(1, 10_000_000),
  isAvailable: zBool,
  leadTimeDays: zNullInt(0, 365),
  gtin: zNullText(20),
  isDemo: zBool,
  sortOrder: zInt(0, 10000),
});

export async function saveVariantAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const raw = formObject(form);
    const productId = zId.parse(raw.productId);
    const variantId = raw.variantId ? zId.parse(raw.variantId) : null;
    await saveVariant(u.id, productId, variantId, variantSchema.parse(raw));
    revalidateProduct(productId);
  }, "Változat mentve.");
}

export async function deleteVariantAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    await deleteVariant(u.id, zId.parse(form.get("variantId")));
    revalidateProduct(String(form.get("productId")));
  }, "Változat törölve.");
}

export async function addVolumeTierAction(_: unknown, form: FormData) {
  return staffAction("pricing:write", async (u) => {
    const raw = formObject(form);
    const data = z.object({ variantId: zId, minQty: zInt(2, 100_000), discountPct: zFloat(0.1, 59.9), audience: z.enum(["ALL", "B2B"]) }).parse(raw);
    await addVolumeTier(u.id, data.variantId, data);
    revalidateProduct(raw.productId);
  }, "Mennyiségi lépcső felvéve.");
}

export async function deleteVolumeTierAction(_: unknown, form: FormData) {
  return staffAction("pricing:write", async (u) => {
    await deleteVolumeTier(u.id, zId.parse(form.get("tierId")));
    revalidateProduct(String(form.get("productId")));
  }, "Lépcső törölve.");
}

export async function addAccessoryAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const raw = formObject(form);
    const data = z.object({ productId: zId, accessoryId: z.string({ required_error: "Válasszon terméket." }).min(1, "Válasszon terméket."), role: z.enum(Object.keys(ACCESSORY_ROLES) as [keyof typeof ACCESSORY_ROLES]) }).parse(raw);
    await addAccessoryLink(u.id, data.productId, data.accessoryId, data.role);
    revalidateProduct(data.productId);
  }, "Kapcsolódó termék hozzárendelve.");
}

export async function removeAccessoryAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    await removeAccessoryLink(u.id, zId.parse(form.get("linkId")));
    revalidateProduct(String(form.get("productId")));
  }, "Hozzárendelés törölve.");
}

const DOC_KINDS = ["SAFETY_SHEET", "USER_GUIDE", "CERTIFICATE", "OTHER"] as const;

export async function addDocumentAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const raw = formObject(form);
    const productId = zId.parse(raw.productId);
    const data = z.object({ kind: z.enum(DOC_KINDS), title: zReqText(200, "A dokumentum címe kötelező."), url: zNullText(500), issuer: zNullText(120), issuedAt: zNullDate, isPublic: zBool }).parse(raw);
    await addDocument(u.id, productId, data);
    revalidateProduct(productId);
  }, "Dokumentum felvéve.");
}

export async function deleteDocumentAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    await deleteDocument(u.id, zId.parse(form.get("documentId")));
    revalidateProduct(String(form.get("productId")));
  }, "Dokumentum törölve.");
}

export async function addProductImageAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const productId = zId.parse(form.get("productId"));
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Válasszon ki egy képfájlt.");
    await addProductImage(u.id, productId, file, String(form.get("alt") ?? ""));
    revalidateProduct(productId);
  }, "Kép feltöltve.");
}

export async function updateProductImageAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const raw = formObject(form);
    const data = z.object({ imageId: zId, alt: zReqText(200, "Adjon meg képleírást (akadálymentesség)."), sortOrder: zInt(0, 100) }).parse(raw);
    await updateProductImage(u.id, data.imageId, data);
    revalidateProduct(String(form.get("productId")));
  }, "Kép mentve.");
}

export async function deleteProductImageAction(_: unknown, form: FormData) {
  return staffAction("products:write", async (u) => {
    const productId = await deleteProductImage(u.id, zId.parse(form.get("imageId")));
    revalidateProduct(productId);
  }, "Kép törölve.");
}
