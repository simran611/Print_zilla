import crypto from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { getOptionalAuthUser, requireAuthUser } from '../utils/auth.js';

export const FREE_DELIVERY_THRESHOLD_PAISE = 99_900; // ₹999
export const STANDARD_DELIVERY_FEE_PAISE = 9_900; // ₹99

const addItemSchema = z.object({
  productId: z.string().uuid(),
  variantSku: z.string().trim().max(120).optional(),
  sizeLabel: z.string().trim().max(80).optional(),
  colorName: z.string().trim().max(80).optional(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  customNote: z.string().trim().max(500).optional(),
});

const patchItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(20).optional(),
  savedForLater: z.boolean().optional(),
  customNote: z.string().trim().max(500).nullable().optional(),
});

const mergeSchema = z.object({
  guestToken: z.string().trim().min(8).max(128),
});

function readGuestToken(request: FastifyRequest): string | null {
  const raw = request.headers['x-guest-token'];
  if (typeof raw === 'string' && raw.trim().length >= 8 && raw.trim().length <= 128) {
    return raw.trim();
  }
  return null;
}

async function resolveCartOwner(
  request: FastifyRequest,
  prisma: PrismaClient,
  jwtSecret: string,
  createIfMissing = false
) {
  const auth = getOptionalAuthUser(request, jwtSecret);
  if (auth) {
    let cart = await prisma.cart.findUnique({ where: { userId: auth.userId } });
    if (!cart && createIfMissing) {
      cart = await prisma.cart.create({ data: { userId: auth.userId } });
    }
    return { cart, guestToken: null as string | null, userId: auth.userId };
  }

  let guestToken = readGuestToken(request);
  if (!guestToken && createIfMissing) {
    guestToken = crypto.randomUUID();
  }
  if (!guestToken) {
    return { cart: null, guestToken: null as string | null, userId: null as string | null };
  }

  let cart = await prisma.cart.findUnique({ where: { guestToken } });
  if (!cart && createIfMissing) {
    cart = await prisma.cart.create({ data: { guestToken } });
  }
  return { cart, guestToken, userId: null as string | null };
}

async function buildCartResponse(prisma: PrismaClient, cartId: string | null, guestToken: string | null) {
  if (!cartId) {
    return {
      guestToken,
      items: [],
      savedForLater: [],
      summary: {
        itemCount: 0,
        subtotalMrpInr: 0,
        subtotalInr: 0,
        discountInr: 0,
        deliveryFeeInr: 0,
        totalInr: 0,
        freeDeliveryRemainingInr: Math.round(FREE_DELIVERY_THRESHOLD_PAISE / 100),
      },
    };
  }

  const rows = await prisma.cartItem.findMany({
    where: { cartId },
    orderBy: { createdAt: 'asc' },
    include: {
      product: {
        include: {
          category: true,
          images: { orderBy: { sortOrder: 'asc' } },
        },
      },
      variant: true,
    },
  });

  const activeItems = [];
  const savedForLater = [];
  let itemCount = 0;
  let subtotalMrpPaise = 0;
  let subtotalPaise = 0;

  for (const row of rows) {
    const unitSellingPaise =
      row.variant?.sellingPricePaise ??
      (row.variant ? row.product.sellingPricePaise + row.variant.priceDeltaPaise : row.product.sellingPricePaise);
    const unitMrpPaise = Math.max(unitSellingPaise, row.product.mrpPaise);
    const primaryImg =
      row.product.images.find((i) => i.cacheStatus === 'CACHED' && i.cdnUrl) ??
      row.product.images[0];

    const serialized = {
      id: row.id,
      productId: row.productId,
      slug: row.product.slug,
      name: row.product.name,
      categoryName: row.product.category.name,
      imageUrl: primaryImg?.cdnUrl ?? primaryImg?.sourceUrl ?? null,
      variantId: row.variantId,
      variantSku: row.variant?.sku ?? null,
      selectedSize: row.variant?.sizeLabel ?? 'Standard',
      selectedColor: row.variant?.colorName ?? 'Obsidian Black',
      material: row.variant?.material ?? row.product.baseMaterial,
      unitPriceInr: Math.round(unitSellingPaise / 100),
      unitMrpInr: Math.round(unitMrpPaise / 100),
      quantity: row.quantity,
      lineTotalInr: Math.round((unitSellingPaise * row.quantity) / 100),
      customNote: row.customNote,
      savedForLater: row.savedForLater,
    };

    if (row.savedForLater) {
      savedForLater.push(serialized);
    } else {
      activeItems.push(serialized);
      itemCount += row.quantity;
      subtotalMrpPaise += unitMrpPaise * row.quantity;
      subtotalPaise += unitSellingPaise * row.quantity;
    }
  }

  const deliveryFeePaise =
    itemCount === 0 || subtotalPaise >= FREE_DELIVERY_THRESHOLD_PAISE
      ? 0
      : STANDARD_DELIVERY_FEE_PAISE;
  const totalPaise = subtotalPaise + deliveryFeePaise;

  return {
    guestToken,
    items: activeItems,
    savedForLater,
    summary: {
      itemCount,
      subtotalMrpInr: Math.round(subtotalMrpPaise / 100),
      subtotalInr: Math.round(subtotalPaise / 100),
      discountInr: Math.round(Math.max(0, subtotalMrpPaise - subtotalPaise) / 100),
      deliveryFeeInr: Math.round(deliveryFeePaise / 100),
      totalInr: Math.round(totalPaise / 100),
      freeDeliveryRemainingInr: Math.round(
        Math.max(0, FREE_DELIVERY_THRESHOLD_PAISE - subtotalPaise) / 100
      ),
    },
  };
}

export async function registerCartRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  jwtSecret: string
) {
  app.get('/api/v1/cart', async (request) => {
    const owner = await resolveCartOwner(request, prisma, jwtSecret, false);
    return buildCartResponse(prisma, owner.cart?.id ?? null, owner.guestToken);
  });

  app.post('/api/v1/cart/items', async (request, reply) => {
    const body = addItemSchema.parse(request.body);
    const owner = await resolveCartOwner(request, prisma, jwtSecret, true);
    if (!owner.cart) {
      throw new AppError('Unable to initialize shopping cart', 500, 'CART_INIT_ERROR');
    }

    const product = await prisma.product.findFirst({
      where: { id: body.productId, publishStatus: 'PUBLISHED' },
      include: { variants: true },
    });
    if (!product) {
      throw new AppError('Product not found or unavailable', 404, 'PRODUCT_NOT_FOUND');
    }

    const matchedVariant =
      (body.variantSku
        ? product.variants.find((v) => v.sku === body.variantSku)
        : undefined) ??
      product.variants.find(
        (v) =>
          (!body.sizeLabel || v.sizeLabel === body.sizeLabel) &&
          (!body.colorName || v.colorName === body.colorName)
      ) ??
      product.variants[0] ??
      null;

    const existingItem = await prisma.cartItem.findFirst({
      where: {
        cartId: owner.cart.id,
        productId: product.id,
        variantId: matchedVariant?.id ?? null,
        customNote: body.customNote ?? null,
        savedForLater: false,
      },
    });

    if (existingItem) {
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: Math.min(20, existingItem.quantity + body.quantity) },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: owner.cart.id,
          productId: product.id,
          variantId: matchedVariant?.id ?? null,
          quantity: body.quantity,
          customNote: body.customNote ?? null,
          savedForLater: false,
        },
      });
    }

    const cartState = await buildCartResponse(prisma, owner.cart.id, owner.guestToken);
    return reply.status(201).send(cartState);
  });

  app.patch('/api/v1/cart/items/:itemId', async (request) => {
    const { itemId } = z.object({ itemId: z.string().uuid() }).parse(request.params);
    const body = patchItemSchema.parse(request.body);
    const owner = await resolveCartOwner(request, prisma, jwtSecret, false);
    if (!owner.cart) {
      throw new AppError('Cart not found', 404, 'CART_NOT_FOUND');
    }

    const item = await prisma.cartItem.findFirst({
      where: { id: itemId, cartId: owner.cart.id },
    });
    if (!item) {
      throw new AppError('Cart item not found', 404, 'CART_ITEM_NOT_FOUND');
    }

    await prisma.cartItem.update({
      where: { id: item.id },
      data: {
        ...(body.quantity !== undefined ? { quantity: body.quantity } : {}),
        ...(body.savedForLater !== undefined ? { savedForLater: body.savedForLater } : {}),
        ...(body.customNote !== undefined ? { customNote: body.customNote } : {}),
      },
    });

    return buildCartResponse(prisma, owner.cart.id, owner.guestToken);
  });

  app.delete('/api/v1/cart/items/:itemId', async (request) => {
    const { itemId } = z.object({ itemId: z.string().uuid() }).parse(request.params);
    const owner = await resolveCartOwner(request, prisma, jwtSecret, false);
    if (!owner.cart) {
      throw new AppError('Cart not found', 404, 'CART_NOT_FOUND');
    }

    const item = await prisma.cartItem.findFirst({
      where: { id: itemId, cartId: owner.cart.id },
    });
    if (!item) {
      throw new AppError('Cart item not found', 404, 'CART_ITEM_NOT_FOUND');
    }

    await prisma.cartItem.delete({ where: { id: item.id } });
    return buildCartResponse(prisma, owner.cart.id, owner.guestToken);
  });

  app.delete('/api/v1/cart', async (request) => {
    const owner = await resolveCartOwner(request, prisma, jwtSecret, false);
    if (owner.cart) {
      await prisma.cartItem.deleteMany({
        where: { cartId: owner.cart.id, savedForLater: false },
      });
    }
    return buildCartResponse(prisma, owner.cart?.id ?? null, owner.guestToken);
  });

  app.post('/api/v1/cart/merge', async (request) => {
    const auth = requireAuthUser(request, jwtSecret);
    const body = mergeSchema.parse(request.body);

    const guestCart = await prisma.cart.findUnique({
      where: { guestToken: body.guestToken },
      include: { items: true },
    });
    let userCart = await prisma.cart.findUnique({ where: { userId: auth.userId } });
    if (!userCart) {
      userCart = await prisma.cart.create({ data: { userId: auth.userId } });
    }

    if (guestCart && guestCart.items.length > 0) {
      await prisma.$transaction(async (tx) => {
        for (const item of guestCart.items) {
          const dup = await tx.cartItem.findFirst({
            where: {
              cartId: userCart!.id,
              productId: item.productId,
              variantId: item.variantId,
              customNote: item.customNote,
              savedForLater: item.savedForLater,
            },
          });
          if (dup) {
            await tx.cartItem.update({
              where: { id: dup.id },
              data: { quantity: Math.min(20, dup.quantity + item.quantity) },
            });
          } else {
            await tx.cartItem.create({
              data: {
                cartId: userCart!.id,
                productId: item.productId,
                variantId: item.variantId,
                quantity: item.quantity,
                customNote: item.customNote,
                savedForLater: item.savedForLater,
              },
            });
          }
        }
        await tx.cart.delete({ where: { id: guestCart.id } });
      });
    }

    return buildCartResponse(prisma, userCart.id, null);
  });
}
