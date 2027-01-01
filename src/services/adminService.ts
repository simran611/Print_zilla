import {
  API_BASE_URL,
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  getAuthToken,
  getOrCreateGuestToken,
  resolveMediaUrl,
} from './apiClient';

export interface AdminOverviewResponse {
  metrics: {
    totalRevenueInr: number;
    totalOrders: number;
    averageOrderValueInr: number;
    unfulfilledOrdersCount: number;
    paidOrdersCount: number;
    pendingPaymentOrdersCount: number;
    deliveredOrdersCount: number;
    activeProductsCount: number;
    archivedProductsCount: number;
    totalCustomersCount: number;
    customQuotesCount: number;
    syncSourcesCount: number;
  };
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    customerPhone: string | null;
    shippingAddress: {
      city?: string;
      state?: string;
    };
    totalAmountInr: number;
    paymentStatus: string;
    paymentMethod: string;
    status: string;
    itemsCount: number;
    createdAt: string;
  }>;
  recentSyncLogs: AdminSyncLog[];
}

export interface AdminOrderItem {
  id: string;
  productId: string | null;
  name: string;
  imageUrl: string | null;
  size: string;
  color: string;
  material: string;
  customNote: string | null;
  quantity: number;
  unitPriceInr: number;
  makerworldModelId: string | null;
  makerworldUrl: string | null;
  makerworldProfileId: string | null;
  providerSource: string;
  estimatedFilamentG: number | null;
  estimatedPrintTimeMin: number | null;
  printFileName: string | null;
  hasDownloadablePrintFile: boolean;
  printFileDownloadPath: string | null;
}

export interface AdminOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotalMrpInr: number;
  discountInr: number;
  deliveryFeeInr: number;
  totalAmountInr: number;
  trackingNumber: string | null;
  courierName: string | null;
  shippingAddress: {
    fullName?: string;
    phone?: string;
    street?: string;
    landmark?: string | null;
    city?: string;
    state?: string;
    pinCode?: string;
  };
  customer: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
  };
  createdAt: string;
  itemsCount: number;
  items: AdminOrderItem[];
  statusHistory: Array<{
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    createdAt: string;
  }>;
}

export interface AdminCustomQuote {
  id: string;
  quoteNumber: string;
  customerName: string;
  customerPhone: string | null;
  fileName: string;
  fileSizeBytes: number;
  hasFile: boolean;
  downloadPath: string | null;
  material: string;
  colorName: string;
  sizeLabel: string;
  quantity: number;
  instructions: string | null;
  estimatedUnitInr: number;
  estimatedTotalInr: number;
  status: string;
  createdAt: string;
}

export interface AdminCustomer {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  role: string;
  tier: string;
  ordersCount: number;
  totalSpentInr: number;
  createdAt: string;
}

export interface AdminSyncSource {
  id: string;
  name: string;
  providerType: 'fetchlayer' | 'sketchfab' | 'thingiverse' | 'printables' | 'custom_site';
  baseUrl: string | null;
  defaultQuery: string;
  isEnabled: boolean;
  configured: boolean;
  builtIn: boolean;
  configHint: string;
  lastSyncedAt: string | null;
}

export interface AdminSyncLog {
  id: string;
  provider: string;
  syncType: string;
  status: string;
  modelsFetched: number;
  modelsCreated: number;
  modelsUpdated: number;
  modelsSkippedLicense?: number;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface AdminProductVariantTier {
  sizeLabel: string;
  priceInr: number;
  estimatedFilamentG: number | null;
  inStock: boolean;
  stockCount: number;
}

export interface AdminProductReview {
  id: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  variantLabel: string | null;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface AdminProductDetail {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  priceInr: number;
  mrpInr: number;
  discountPercent: number;
  isAutoPriced: boolean;
  isAvailable: boolean;
  inStock: boolean;
  weightGrams: number;
  ratingAvg: number;
  reviewCount: number;
  publishStatus: string;
  variants: AdminProductVariantTier[];
  reviews: AdminProductReview[];
}

export async function downloadAdminFile(path: string, fallbackFileName: string): Promise<void> {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      'X-Guest-Token': getOrCreateGuestToken(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      if (err.error?.message) message = err.error.message;
    } catch {
      // ignore non-json
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || fallbackFileName;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface AdminAuthSession {
  authenticated: boolean;
  admin: {
    email: string;
    role: 'ADMIN' | 'SUPER_ADMIN';
  };
  expiresAt?: string;
}

export const adminService = {
  async checkSession(signal?: AbortSignal): Promise<AdminAuthSession> {
    return apiGet<AdminAuthSession>('/api/admin/auth', signal);
  },

  async login(email: string, password: string): Promise<AdminAuthSession> {
    return apiPost<AdminAuthSession>('/api/admin/auth', { email, password });
  },

  async logout(): Promise<void> {
    await apiDelete('/api/admin/auth');
  },

  async getOverview(signal?: AbortSignal): Promise<AdminOverviewResponse> {
    return apiGet<AdminOverviewResponse>('/api/v1/admin/overview', signal);
  },

  async listOrders(
    params: { status?: string; paymentStatus?: string; q?: string } = {},
    signal?: AbortSignal
  ): Promise<AdminOrder[]> {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.paymentStatus) qs.set('paymentStatus', params.paymentStatus);
    if (params.q?.trim()) qs.set('q', params.q.trim());
    const data = await apiGet<{ items: AdminOrder[] }>(
      `/api/v1/admin/orders${qs.toString() ? `?${qs.toString()}` : ''}`,
      signal
    );
    return data.items.map((o) => ({
      ...o,
      items: o.items.map((item) => ({
        ...item,
        imageUrl: item.imageUrl ? resolveMediaUrl(item.imageUrl) : null,
      })),
    }));
  },

  async updateOrderStatus(
    orderId: string,
    payload: {
      status: string;
      trackingNumber?: string;
      courierName?: string;
      note?: string;
    }
  ): Promise<void> {
    await apiPatch(`/api/v1/orders/${encodeURIComponent(orderId)}/status`, payload);
  },

  async updateOrder(
    orderId: string,
    payload: {
      status?: string;
      paymentStatus?: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
      discountInr?: number;
      deliveryFeeInr?: number;
      trackingNumber?: string;
      courierName?: string;
      note?: string;
      itemUpdates?: Array<{
        id: string;
        unitPriceInr?: number;
        quantity?: number;
        customNote?: string;
      }>;
    }
  ): Promise<void> {
    await apiPatch(`/api/v1/admin/orders/${encodeURIComponent(orderId)}`, payload);
  },

  async getProductDetail(idOrSlug: string, signal?: AbortSignal): Promise<AdminProductDetail> {
    const data = await apiGet<{ product: AdminProductDetail }>(
      `/api/v1/admin/products/${encodeURIComponent(idOrSlug)}`,
      signal
    );
    return data.product;
  },

  async updateProduct(
    id: string,
    payload: {
      name?: string;
      priceInr?: number;
      mrpInr?: number;
      discountPercent?: number;
      weightGrams?: number;
      isAvailable?: boolean;
      resetToAutoPrice?: boolean;
      variantUpdates?: Array<{
        sizeLabel: string;
        priceInr?: number;
        inStock?: boolean;
      }>;
    }
  ): Promise<void> {
    await apiPatch(`/api/v1/admin/products/${encodeURIComponent(id)}`, payload);
  },

  async deleteProductReview(productId: string, reviewId: string): Promise<void> {
    await apiDelete(
      `/api/v1/admin/products/${encodeURIComponent(productId)}/reviews/${encodeURIComponent(reviewId)}`
    );
  },

  async attachProductPrintFile(
    productId: string,
    payload: { fileName: string; dataBase64?: string; printFileUrl?: string }
  ): Promise<{ printFileName: string | null; hasLocalPrintFile: boolean }> {
    return apiPost(`/api/v1/admin/products/${encodeURIComponent(productId)}/print-file`, payload);
  },

  async listCustomQuotes(signal?: AbortSignal): Promise<AdminCustomQuote[]> {
    const data = await apiGet<{ items: AdminCustomQuote[] }>(
      '/api/v1/admin/custom-quotes',
      signal
    );
    return data.items;
  },

  async updateCustomQuoteStatus(id: string, status: string): Promise<void> {
    await apiPatch(`/api/v1/admin/custom-quotes/${encodeURIComponent(id)}/status`, { status });
  },

  async listCustomers(signal?: AbortSignal): Promise<AdminCustomer[]> {
    const data = await apiGet<{ items: AdminCustomer[] }>('/api/v1/admin/customers', signal);
    return data.items;
  },

  async getSyncSources(
    signal?: AbortSignal
  ): Promise<{ sources: AdminSyncSource[]; logs: AdminSyncLog[] }> {
    return apiGet('/api/v1/admin/sync/sources', signal);
  },

  async addSyncSource(payload: {
    name: string;
    providerType: 'custom_site' | 'fetchlayer' | 'sketchfab' | 'thingiverse' | 'printables';
    baseUrl: string;
    defaultQuery: string;
  }): Promise<void> {
    await apiPost('/api/v1/admin/sync/sources', payload);
  },

  async removeSyncSource(id: string): Promise<void> {
    await apiDelete(`/api/v1/admin/sync/sources/${encodeURIComponent(id)}`);
  },

  async runSync(payload: {
    providerType: 'fetchlayer' | 'sketchfab' | 'thingiverse' | 'printables' | 'custom_site';
    query: string;
    limit?: number;
    pages?: number;
    cursor?: string;
    sortBy?: 'relevance' | 'trending' | 'downloads' | 'likes' | 'newest';
    fetchDetails?: boolean;
    sourceId?: string;
    feedUrl?: string;
    siteName?: string;
    forceCategorySlug?: string;
    markActionFigureFeatured?: boolean;
  }): Promise<{
    summary: {
      modelsFetched: number;
      modelsCreated: number;
      modelsUpdated: number;
      modelsPublished: number;
      creditsOrRequestsUsed?: number;
      nextCursor?: string;
    };
  }> {
    return apiPost('/api/v1/admin/sync/run', payload);
  },

  async syncCollection(payload: {
    collection: string;
    limit?: number;
    cursor?: string;
    fetchDetails?: boolean;
    onlyNew?: boolean;
  }): Promise<{
    summary: {
      collectionTitle?: string;
      modelsFetched: number;
      modelsCreated: number;
      modelsUpdated: number;
      modelsPublished: number;
      modelsSkippedExisting?: number;
      creditsOrRequestsUsed: number;
      nextCursor?: string;
      providerNotes?: string[];
    };
  }> {
    return apiPost('/api/v1/admin/sync/collection', payload);
  },

  async syncActionFiguresBatch(payload: {
    providers?: Array<'fetchlayer' | 'printables' | 'sketchfab' | 'thingiverse'>;
    pack?: 'all' | 'marvel_realistic' | 'anime_realistic' | 'trending_collection';
    queries?: string[];
    limitPerQuery?: number;
  } = {}): Promise<{
    totals: {
      fetched: number;
      created: number;
      updated: number;
      published: number;
    };
  }> {
    return apiPost('/api/v1/admin/sync/action-figures', payload);
  },

  async enrichProductGalleries(payload: {
    mode: 'free_cache' | 'fetchlayer';
    batchLimit?: number;
  }): Promise<{
    mode: 'free_cache' | 'fetchlayer';
    processed: number;
    enrichedProducts: number;
    addedImages: number;
    creditsUsed: number;
    remainingSingleImageCount: number;
  }> {
    return apiPost('/api/v1/admin/sync/enrich-images', payload);
  },

  async getSystemHealth(signal?: AbortSignal, refresh = false): Promise<AdminSystemHealth> {
    return apiGet(
      refresh ? '/api/v1/admin/system-health?refresh=1' : '/api/v1/admin/system-health',
      signal
    );
  },

  async getAdminNotifications(signal?: AbortSignal): Promise<{
    items: AdminNotificationItem[];
    unreadCount: number;
  }> {
    return apiGet('/api/v1/admin/notifications', signal);
  },

  async sendTestNotification(): Promise<{
    dispatched: boolean;
    channels: { webPush: boolean; email: boolean; webhook: boolean; sms: boolean };
  }> {
    return apiPost('/api/v1/admin/notifications/test', {});
  },

  async clearSystemCache(): Promise<{ cleared: boolean; clearedAt: string }> {
    return apiPost('/api/v1/admin/system-health/clear-cache', {});
  },

  async repairFailedImages(batchLimit = 35): Promise<{
    processed: number;
    repaired: number;
    archivedDead: number;
    remainingFailed: number;
  }> {
    return apiPost('/api/v1/admin/system-health/repair-images', { batchLimit });
  },

  async offloadToFirestore(): Promise<{
    ok: boolean;
    summary: AdminFailoverRunSummary;
  }> {
    return apiPost('/api/v1/admin/system-health/offload-to-firestore', {});
  },

  async getAnalytics(days = 14, signal?: AbortSignal): Promise<AdminAnalyticsResponse> {
    return apiGet(`/api/v1/admin/analytics?days=${days}`, signal);
  },

  async listChats(status = 'ALL', signal?: AbortSignal): Promise<AdminChatThreadSummary[]> {
    const data = await apiGet<{ items: AdminChatThreadSummary[] }>(
      `/api/v1/admin/chats?status=${encodeURIComponent(status)}`,
      signal
    );
    return data.items;
  },

  async getChatThread(id: string, signal?: AbortSignal): Promise<AdminChatThreadDetail> {
    const data = await apiGet<{ thread: AdminChatThreadDetail }>(
      `/api/v1/admin/chats/${encodeURIComponent(id)}`,
      signal
    );
    return data.thread;
  },

  async createChatThread(payload: {
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    subject: string;
    message: string;
  }): Promise<void> {
    await apiPost('/api/v1/admin/chats', payload);
  },

  async replyToChat(
    id: string,
    payload: { body: string; status?: 'OPEN' | 'PENDING' | 'RESOLVED' }
  ): Promise<AdminChatMessage> {
    const data = await apiPost<{ message: AdminChatMessage }>(
      `/api/v1/admin/chats/${encodeURIComponent(id)}/messages`,
      payload
    );
    return data.message;
  },

  async updateChatThread(
    id: string,
    payload: { status?: 'OPEN' | 'PENDING' | 'RESOLVED'; subject?: string }
  ): Promise<void> {
    await apiPatch(`/api/v1/admin/chats/${encodeURIComponent(id)}`, payload);
  },

  async getFeedbackAndLeads(signal?: AbortSignal): Promise<AdminFeedbackLeadsResponse> {
    return apiGet('/api/v1/admin/feedback-leads', signal);
  },

  async createLead(payload: {
    type: 'LEAD' | 'FEEDBACK' | 'BULK_INQUIRY' | 'SUPPORT';
    name: string;
    phone?: string;
    email?: string;
    companyOrCity?: string;
    subject: string;
    message: string;
    rating?: number;
  }): Promise<void> {
    await apiPost('/api/v1/admin/feedback-leads', payload);
  },

  async updateLead(
    id: string,
    payload: {
      status?: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'RESOLVED' | 'ARCHIVED';
      type?: 'LEAD' | 'FEEDBACK' | 'BULK_INQUIRY' | 'SUPPORT';
      adminNotes?: string;
    }
  ): Promise<void> {
    await apiPatch(`/api/v1/admin/feedback-leads/${encodeURIComponent(id)}`, payload);
  },

  async deleteLead(id: string): Promise<void> {
    await apiDelete(`/api/v1/admin/feedback-leads/${encodeURIComponent(id)}`);
  },

  async getPartners(signal?: AbortSignal): Promise<AdminPartnersResponse> {
    return apiGet('/api/v1/admin/partners', signal);
  },

  async createPartner(payload: {
    partnerName: string;
    partnerEmail?: string;
    partnerPhone?: string;
    code: string;
    targetPath?: string;
    commissionPercent?: number;
    customerDiscountPercent?: number;
    notes?: string;
  }): Promise<void> {
    await apiPost('/api/v1/admin/partners', payload);
  },

  async updatePartner(
    id: string,
    payload: {
      partnerName?: string;
      commissionPercent?: number;
      customerDiscountPercent?: number;
      isActive?: boolean;
      notes?: string;
    }
  ): Promise<void> {
    await apiPatch(`/api/v1/admin/partners/${encodeURIComponent(id)}`, payload);
  },

  async deletePartner(id: string): Promise<void> {
    await apiDelete(`/api/v1/admin/partners/${encodeURIComponent(id)}`);
  },

  async recordPartnerConversion(
    id: string,
    payload: { orderNumber: string; orderAmountInr: number; note?: string }
  ): Promise<void> {
    await apiPost(`/api/v1/admin/partners/${encodeURIComponent(id)}/conversions`, payload);
  },

  async recordPartnerPayout(id: string, amountInr: number): Promise<void> {
    await apiPost(`/api/v1/admin/partners/${encodeURIComponent(id)}/payout`, { amountInr });
  },

  async getSettings(signal?: AbortSignal): Promise<AdminSettingsResponse> {
    return apiGet('/api/v1/admin/settings', signal);
  },

  async updateSettings(payload: Partial<AdminStoreSettings>): Promise<AdminStoreSettings> {
    const data = await apiPatch<{ settings: AdminStoreSettings }>(
      '/api/v1/admin/settings',
      payload
    );
    return data.settings;
  },

  async listCoupons(): Promise<AdminCouponItem[]> {
    const data = await apiGet<{ items: AdminCouponItem[] }>('/api/v1/admin/coupons');
    return data.items;
  },

  async createCoupon(payload: {
    code: string;
    title: string;
    discountType: 'PERCENT' | 'FLAT';
    discountValue: number;
    minOrderInr?: number;
    maxDiscountInr?: number | null;
    maxUses?: number | null;
    expiresAt?: string | null;
    firstOrderOnly?: boolean;
  }): Promise<void> {
    await apiPost('/api/v1/admin/coupons', payload);
  },

  async updateCoupon(id: string, payload: { isActive?: boolean }): Promise<void> {
    await apiPatch(`/api/v1/admin/coupons/${encodeURIComponent(id)}`, payload);
  },

  async deleteCoupon(id: string): Promise<void> {
    await apiDelete(`/api/v1/admin/coupons/${encodeURIComponent(id)}`);
  },

  async listQuestions(): Promise<AdminQuestionItem[]> {
    const data = await apiGet<{ items: AdminQuestionItem[] }>('/api/v1/admin/questions');
    return data.items;
  },

  async answerQuestion(id: string, answer: string): Promise<void> {
    await apiPatch(`/api/v1/admin/questions/${encodeURIComponent(id)}/answer`, { answer });
  },

  async deleteQuestion(id: string): Promise<void> {
    await apiDelete(`/api/v1/admin/questions/${encodeURIComponent(id)}`);
  },

  async listReturnRequests(): Promise<AdminReturnRequestItem[]> {
    const data = await apiGet<{ items: AdminReturnRequestItem[] }>('/api/v1/admin/return-requests');
    return data.items;
  },

  async updateReturnRequest(
    id: string,
    payload: { status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'COMPLETED'; adminNote?: string }
  ): Promise<void> {
    await apiPatch(`/api/v1/admin/return-requests/${encodeURIComponent(id)}`, payload);
  },
};

export type AdminQuotaHealthStatus = 'ok' | 'warning' | 'critical';

export interface AdminInfrastructureWarning {
  id: string;
  platform: 'neon' | 'firestore' | 'vercel' | 'github' | 'storage' | 'sync' | 'runtime';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  actionHint: string;
  usedPercent?: number;
}

export interface AdminFailoverRunSummary {
  triggeredAt: string;
  reason: 'auto_threshold' | 'manual';
  neonBeforeMb: number;
  neonAfterMb: number;
  payloadsOffloaded: number;
  logsArchived: number;
  analyticsArchived: number;
  notificationsArchived: number;
  skippedReason?: string;
}

export interface AdminPostgresTableStat {
  tableName: string;
  totalMb: number;
  liveRows: number;
  deadRows: number;
}

export interface AdminSystemHealth {
  status: 'healthy' | 'degraded' | 'critical';
  timestamp: string;
  runtime: {
    environment: string;
    nodeVersion: string;
    uptimeSeconds: number;
    memoryRssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    platform: string;
  };
  services: {
    postgres: { ok: boolean; latencyMs: number; error?: string };
    redis: { ok: boolean; configured?: boolean; latencyMs: number; error?: string };
    firestore?: { ok: boolean; configured: boolean; latencyMs: number; error?: string };
  };
  platforms?: {
    neon: {
      planLabel: string;
      usedMb: number;
      limitMb: number;
      remainingMb: number;
      usedPercent: number;
      status: AdminQuotaHealthStatus;
      databaseBytes: number;
      totalDeadTuples: number;
      topTables: AdminPostgresTableStat[];
      neonConsoleSynced: boolean;
      syntheticStorageMb: number | null;
      historyMb: number | null;
      computeHoursUsed: number | null;
      networkTransferMb: number | null;
      note: string;
    };
    firestore?: {
      configured: boolean;
      reachable: boolean;
      projectId: string | null;
      planLabel: string;
      usedMb: number;
      usedKb: number;
      limitMb: number;
      remainingMb: number;
      usedPercent: number;
      status: AdminQuotaHealthStatus;
      chatThreadsCount: number;
      chatMessagesCount: number;
      reviewsCount: number;
      totalDocuments: number;
      oversizedDocsCount: number;
      dailyFreeReads: number;
      dailyFreeWrites: number;
      note: string;
    };
    fileStorage: {
      mode: 'vercel-ephemeral-tmp' | 'local-disk';
      directory: string;
      cachedFileCount: number;
      imageCacheMb: number;
      limitMb: number;
      remainingMb: number;
      usedPercent: number;
      status: AdminQuotaHealthStatus;
      hostDiskFreeGb: number | null;
      hostDiskTotalGb: number | null;
      hostDiskUsedPercent: number | null;
    };
    vercel: {
      runningOnVercel: boolean;
      region: string;
      commitSha: string | null;
      maxDurationSeconds: number;
      payloadLimitMb: number;
      monthlyTransferLimitGb: number;
      tmpUsedMb: number;
      tmpLimitMb: number;
      tmpRemainingMb: number;
      tmpUsedPercent: number;
      status: AdminQuotaHealthStatus;
      liveDeploymentState: string | null;
      liveDeploymentUrl: string | null;
      apiSynced: boolean;
      note: string;
    };
    github: {
      repo: string;
      usedMb: number;
      limitMb: number;
      remainingMb: number;
      usedPercent: number;
      status: AdminQuotaHealthStatus;
      visibility: 'public' | 'private' | 'unknown';
      defaultBranch: string;
      lastPushedAt: string | null;
      reachable: boolean;
      note: string;
    };
  };
  failover?: {
    configured: boolean;
    active: boolean;
    thresholdPct: number;
    firestoreCeilingPct: number;
    neonUsedPct: number;
    firestoreUsedPct: number;
    offloadedPayloadsCount: number;
    archivedLogsCount: number;
    spilledAnalyticsCount: number;
    spilledLeadsCount: number;
    archivedNotificationsCount: number;
    lastOffload: AdminFailoverRunSummary | null;
  };
  warnings?: AdminInfrastructureWarning[];
  catalog: {
    publishedProducts: number;
    archivedProducts: number;
    unavailableProducts: number;
    customQuotes: number;
    reviewsCount: number;
    images: {
      cached: number;
      pending: number;
      failed: number;
    };
  };
  sync: {
    runs24h: number;
    failedRuns24h: number;
    lastSucceededAt: string | null;
    lastFailedAt: string | null;
    lastErrorMessage: string | null;
    embeddedWorkerEnabled: boolean;
    recurringSyncEnabled: boolean;
    cronExpression: string;
    providers: {
      fetchlayerConfigured: boolean;
      sketchfabConfigured: boolean;
      thingiverseConfigured: boolean;
    };
  };
  security: {
    requireAdminAuth: boolean;
    activeSessions: number;
    violations24h: number;
    bannedUsers: number;
    openSupportChats: number;
  };
}

export interface AdminAnalyticsResponse {
  periodDays: number;
  summary: {
    revenueInr: number;
    ordersCount: number;
    paidOrdersCount: number;
    cancelledOrdersCount: number;
    averageOrderValueInr: number;
    quotesCount: number;
    completedQuotesCount: number;
    totalCustomers: number;
    repeatCustomers: number;
    repeatRatePercent: number;
    avgReviewRating: number;
    totalReviews: number;
    openChatsCount: number;
    totalChatsCount: number;
    unreadAdminMessages: number;
    partnerClicks: number;
    partnerConversions: number;
    partnerSalesInr: number;
    partnerCommissionInr: number;
  };
  visitorStats: {
    totalUniqueVisitors: number;
    firstTimeVisitorsInPeriod: number;
    returningVisitorsInPeriod: number;
    todayNewVisitors: number;
    totalVisitsAllTime: number;
    pageVisitsInPeriod: number;
    productClicksInPeriod: number;
    categoryClicksInPeriod: number;
    searchesInPeriod: number;
    cartAddsInPeriod: number;
    buyNowClicksInPeriod: number;
    wishlistAddsInPeriod: number;
    checkoutStartsInPeriod: number;
  };
  dailySeries: Array<{
    date: string;
    label: string;
    revenueInr: number;
    ordersCount: number;
    quotesCount: number;
    chatsCount: number;
    newVisitorsCount?: number;
    pageVisitsCount?: number;
  }>;
  paymentBreakdown: Array<{ method: string; count: number; revenueInr: number }>;
  statusBreakdown: Array<{ status: string; count: number }>;
  topProducts: Array<{ id: string; name: string; unitsSold: number; revenueInr: number }>;
  mostAddedToCart: Array<{
    id: string;
    name: string;
    addToCartCount: number;
    buyNowCount: number;
    totalQtyAdded: number;
    activeCartUnits: number;
  }>;
  mostClickedProducts: Array<{
    id: string;
    name: string;
    clicks: number;
    uniqueVisitors: number;
  }>;
  mostClickedCategories: Array<{
    slug: string;
    name: string;
    clicks: number;
    uniqueVisitors: number;
    unitsSold: number;
    productCount: number;
  }>;
  topSearchQueries: Array<{
    query: string;
    searches: number;
    uniqueVisitors: number;
  }>;
  topCategories: Array<{ slug: string; name: string; productCount: number }>;
  ratingDistribution: Array<{ stars: number; count: number }>;
}

export interface AdminChatMessage {
  id: string;
  senderType: 'CUSTOMER' | 'ADMIN' | 'SYSTEM';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface AdminChatThreadSummary {
  id: string;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  subject: string;
  channel: string;
  status: 'OPEN' | 'PENDING' | 'RESOLVED';
  unreadAdminCount: number;
  messagesCount: number;
  lastMessagePreview: string;
  lastMessageSender: string | null;
  lastMessageAt: string;
  createdAt: string;
}

export interface AdminChatThreadDetail {
  id: string;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  subject: string;
  channel: string;
  status: 'OPEN' | 'PENDING' | 'RESOLVED';
  unreadAdminCount: number;
  lastMessageAt: string;
  createdAt: string;
  messages: AdminChatMessage[];
}

export interface AdminLeadItem {
  id: string;
  type: 'LEAD' | 'FEEDBACK' | 'BULK_INQUIRY' | 'SUPPORT';
  name: string;
  phone: string | null;
  email: string | null;
  companyOrCity: string | null;
  subject: string;
  message: string;
  rating: number | null;
  sourcePage: string | null;
  status: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'RESOLVED' | 'ARCHIVED';
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFeedbackReviewItem {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  customerName: string;
  customerPhone: string | null;
  rating: number;
  title: string;
  comment: string;
  variantLabel: string | null;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface AdminFeedbackLeadsResponse {
  stats: {
    totalLeads: number;
    newLeads: number;
    bulkInquiries: number;
    totalReviews: number;
    averageRating: number;
  };
  leads: AdminLeadItem[];
  reviews: AdminFeedbackReviewItem[];
}

export interface AdminPartnerItem {
  id: string;
  partnerName: string;
  partnerEmail: string | null;
  partnerPhone: string | null;
  code: string;
  targetPath: string;
  commissionPercent: number;
  customerDiscountPercent: number;
  clicksCount: number;
  conversionsCount: number;
  conversionRatePercent: number;
  totalSalesInr: number;
  totalCommissionInr: number;
  paidOutInr: number;
  pendingPayoutInr: number;
  isActive: boolean;
  notes: string | null;
  lastClickAt: string | null;
  createdAt: string;
  recentConversions: Array<{
    id: string;
    orderNumber: string;
    orderAmountInr: number;
    commissionInr: number;
    status: string;
    note: string | null;
    createdAt: string;
  }>;
}

export interface AdminPartnersResponse {
  summary: {
    totalPartners: number;
    activePartners: number;
    totalClicks: number;
    totalConversions: number;
    totalSalesInr: number;
    totalCommissionEarnedInr: number;
    totalPaidOutInr: number;
    pendingPayoutInr: number;
  };
  items: AdminPartnerItem[];
}

export interface AdminStoreSettings {
  id: string;
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  announcementEnabled: boolean;
  announcementText: string;
  dispatchPromiseText: string;
  pricePerGramInr: number;
  freeShippingThresholdInr: number;
  standardDeliveryFeeInr: number;
  customQuoteBaseInr: number;
  codEnabled: boolean;
  upiEnabled: boolean;
  cardEnabled: boolean;
  autoSyncEnabled: boolean;
  makerworldOnlyMode: boolean;
  defaultSyncLimit: number;
  maintenanceMode: boolean;
  orderAlertEmail: string;
  lowRatingAlertThreshold: number;
  updatedAt: string;
}

export interface AdminNotificationItem {
  id: string;
  kind: 'ORDER' | 'PAYMENT' | 'QUOTE' | 'CHAT' | 'LEAD';
  title: string;
  body: string;
  tab: 'orders' | 'quotes' | 'analytics' | 'feedback';
  createdAt: string;
  unread: boolean;
}

export interface AdminCouponItem {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FLAT';
  discountValue: number;
  minOrderInr: number;
  maxDiscountInr: number | null;
  maxUses: number | null;
  usedCount: number;
  firstOrderOnly: boolean;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface AdminQuestionItem {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  askerName: string;
  question: string;
  answer: string | null;
  answeredBy: string | null;
  answeredAt: string | null;
  isPublished: boolean;
  createdAt: string;
}

export interface AdminReturnRequestItem {
  id: string;
  orderId: string;
  orderNumber: string;
  type: 'CANCEL' | 'RETURN' | 'REPLACEMENT';
  reason: string;
  note: string | null;
  photoUrl: string | null;
  status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  adminNote: string | null;
  customerName: string;
  customerPhone: string | null;
  createdAt: string;
}

export interface AdminSettingsResponse {
  settings: AdminStoreSettings;
  integrations: {
    environment: string;
    requireAdminAuth: boolean;
    smsProvider: string;
    smsConfigured?: boolean;
    emailConfigured?: boolean;
    adminWebhookConfigured?: boolean;
    razorpayConfigured?: boolean;
    razorpayMode?: 'live' | 'test' | 'sandbox';
    razorpayKeyId?: string | null;
    fetchlayerConfigured: boolean;
    sketchfabConfigured: boolean;
    thingiverseConfigured: boolean;
    webPushConfigured: boolean;
    corsOrigin: string;
  };
}
