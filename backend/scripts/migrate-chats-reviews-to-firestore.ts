import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  appendFirestoreChatMessage,
  createFirestoreChatThread,
  getFirestoreChatById,
  upsertFirestoreProductReview,
} from '../src/services/firestoreStore.js';

async function main() {
  const prisma = new PrismaClient();
  try {
    const threads = await prisma.chatThread.findMany({
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    let migratedChats = 0;
    for (const t of threads) {
      const existing = await getFirestoreChatById(t.id);
      if (!existing && t.messages.length > 0) {
        const first = t.messages[0];
        await createFirestoreChatThread({
          id: t.id,
          guestToken: t.guestToken,
          userId: t.userId,
          customerName: t.customerName,
          customerPhone: t.customerPhone,
          customerEmail: t.customerEmail,
          subject: t.subject,
          channel: t.channel,
          status: t.status,
          unreadAdminCount: t.unreadAdminCount,
          initialSenderType: first.senderType,
          initialSenderName: first.senderName,
          initialBody: first.body,
          createdAt: t.createdAt.toISOString(),
        });
        for (const extra of t.messages.slice(1)) {
          await appendFirestoreChatMessage({
            threadId: t.id,
            senderType: extra.senderType,
            senderName: extra.senderName,
            body: extra.body,
          });
        }
        migratedChats++;
      }
    }

    const reviews = await prisma.productReview.findMany({
      where: { deletedAt: null },
      include: {
        user: { select: { fullName: true } },
      },
    });

    let migratedReviews = 0;
    for (const r of reviews) {
      await upsertFirestoreProductReview({
        productId: r.productId,
        userId: r.userId,
        userName: r.user.fullName,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        variantLabel: r.variantLabel,
        photoUrls: r.photoUrls,
        helpfulCount: r.helpfulCount,
        isVerifiedPurchase: r.isVerifiedPurchase,
        existingId: r.id,
        createdAt: r.createdAt.toISOString(),
      });
      migratedReviews++;
    }

    console.log(
      JSON.stringify({
        ok: true,
        migratedChats,
        totalChatsInPostgres: threads.length,
        migratedReviews,
        totalReviewsInPostgres: reviews.length,
      })
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
