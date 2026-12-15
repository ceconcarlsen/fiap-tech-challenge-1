/**
 * Lifecycle of a service order (Ordem de Serviço).
 *
 *   RECEIVED ──► IN_DIAGNOSIS ──► AWAITING_APPROVAL ──(approved)──► IN_PROGRESS ──► COMPLETED ──► DELIVERED
 *                                        │                                            ▲
 *                                        └──────────────(rejected)────────────────────┘
 */
export enum ServiceOrderStatus {
  /** Recebida */
  RECEIVED = 'RECEIVED',
  /** Em diagnóstico */
  IN_DIAGNOSIS = 'IN_DIAGNOSIS',
  /** Aguardando aprovação */
  AWAITING_APPROVAL = 'AWAITING_APPROVAL',
  /** Em execução */
  IN_PROGRESS = 'IN_PROGRESS',
  /** Finalizada */
  COMPLETED = 'COMPLETED',
  /** Entregue */
  DELIVERED = 'DELIVERED',
}

export const ALLOWED_TRANSITIONS: Readonly<Record<ServiceOrderStatus, ServiceOrderStatus[]>> = {
  [ServiceOrderStatus.RECEIVED]: [ServiceOrderStatus.IN_DIAGNOSIS],
  [ServiceOrderStatus.IN_DIAGNOSIS]: [ServiceOrderStatus.AWAITING_APPROVAL],
  [ServiceOrderStatus.AWAITING_APPROVAL]: [
    ServiceOrderStatus.IN_PROGRESS, // budget approved
    ServiceOrderStatus.COMPLETED, // budget rejected: vehicle is returned without the work
  ],
  [ServiceOrderStatus.IN_PROGRESS]: [ServiceOrderStatus.COMPLETED],
  [ServiceOrderStatus.COMPLETED]: [ServiceOrderStatus.DELIVERED],
  [ServiceOrderStatus.DELIVERED]: [],
};

/** Statuses in which services, parts and supplies can still be added to the order. */
export const EDITABLE_STATUSES: readonly ServiceOrderStatus[] = [
  ServiceOrderStatus.RECEIVED,
  ServiceOrderStatus.IN_DIAGNOSIS,
];
