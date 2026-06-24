// Shared helpers for the Returns + Refunds APIs.
//
// The serializers are intentionally permissive: they accept any Return/Refund
// shaped payload (with or without nested relations) and ISO-format every Date
// field so the JSON response is safe to ship to the client.  The Prisma
// `include` clauses are co-located here so the list route, detail route, and
// action endpoints all share the same relation shape.

import type { Prisma } from '@prisma/client'

// ----- Returns -------------------------------------------------------------

// Lightweight include used by the list endpoint (list view only needs the
// order header + customer snapshot + items — not the order's line items).
export const returnListInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      customerId: true,
      customer: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
    },
  },
  customer: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  items: true,
} as const satisfies Prisma.ReturnInclude

// Full include used by the detail + action endpoints (pulls the order's items
// + customer phone + per-item product snapshot too).
export const returnDetailInclude = {
  order: {
    include: {
      customer: {
        select: { id: true, firstName: true, lastName: true, email: true, phone: true },
      },
      items: {
        include: {
          product: { select: { id: true, productName: true, primaryImageUrl: true } },
        },
      },
    },
  },
  customer: {
    select: { id: true, firstName: true, lastName: true, email: true, phone: true },
  },
  items: {
    include: {
      product: { select: { id: true, productName: true, primaryImageUrl: true } },
    },
  },
} as const satisfies Prisma.ReturnInclude

interface ReturnLike {
  requestedAt: Date
  approvedAt?: Date | null
  receivedAt?: Date | null
  restockedAt?: Date | null
  restockedBy?: string | null
  rejectedAt?: Date | null
  inspectedAt?: Date | null
  createdAt: Date
  updatedAt: Date
  customer?: { firstName: string; lastName: string } | null
  order?: { orderNumber?: string | null } | null
  [key: string]: unknown
}

/** ISO-serialize every Date on a Return payload + add flat convenience fields. */
export function serializeReturn<T extends ReturnLike>(r: T) {
  const customerName = r.customer
    ? `${r.customer.firstName} ${r.customer.lastName}`.trim()
    : null
  return {
    ...r,
    customerName,
    orderNumber: r.order?.orderNumber ?? null,
    requestedAt: r.requestedAt.toISOString(),
    approvedAt: r.approvedAt?.toISOString() ?? null,
    receivedAt: r.receivedAt?.toISOString() ?? null,
    restockedAt: r.restockedAt?.toISOString() ?? null,
    rejectedAt: r.rejectedAt?.toISOString() ?? null,
    inspectedAt: r.inspectedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }
}

// ----- Refunds -------------------------------------------------------------

export const refundListInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      grandTotal: true,
      customerId: true,
      customer: {
        select: { id: true, firstName: true, lastName: true, email: true },
      },
    },
  },
  customer: {
    select: { id: true, firstName: true, lastName: true, email: true, phone: true },
  },
  invoice: {
    select: { id: true, invoiceNumber: true, amount: true, status: true },
  },
} as const satisfies Prisma.RefundInclude

export const refundDetailInclude = {
  order: {
    include: {
      customer: {
        select: { id: true, firstName: true, lastName: true, email: true, phone: true },
      },
      items: {
        include: {
          product: { select: { id: true, productName: true, primaryImageUrl: true } },
        },
      },
    },
  },
  customer: {
    select: { id: true, firstName: true, lastName: true, email: true, phone: true },
  },
  invoice: {
    select: { id: true, invoiceNumber: true, amount: true, status: true, issuedDate: true },
  },
} as const satisfies Prisma.RefundInclude

interface RefundLike {
  requestedAt: Date
  approvedAt?: Date | null
  rejectedAt?: Date | null
  refundedAt?: Date | null
  createdAt: Date
  updatedAt: Date
  customer?: { firstName: string; lastName: string } | null
  order?: { orderNumber?: string | null } | null
  invoice?: { issuedDate?: Date } | null
  [key: string]: unknown
}

/** ISO-serialize every Date on a Refund payload + add flat convenience fields. */
export function serializeRefund<T extends RefundLike>(r: T) {
  const customerName = r.customer
    ? `${r.customer.firstName} ${r.customer.lastName}`.trim()
    : null
  return {
    ...r,
    customerName,
    orderNumber: r.order?.orderNumber ?? null,
    requestedAt: r.requestedAt.toISOString(),
    approvedAt: r.approvedAt?.toISOString() ?? null,
    rejectedAt: r.rejectedAt?.toISOString() ?? null,
    refundedAt: r.refundedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    invoice: r.invoice
      ? {
          ...r.invoice,
          issuedDate:
            r.invoice.issuedDate instanceof Date
              ? r.invoice.issuedDate.toISOString()
              : r.invoice.issuedDate ?? null,
        }
      : r.invoice,
  }
}
