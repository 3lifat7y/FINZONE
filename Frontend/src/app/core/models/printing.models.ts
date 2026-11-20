/**
 * Printing and Hardware Peripherals Data Transfer Models
 * Younes Perfumes & Cosmetics POS System
 */

export type QzConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface QzConnectionState {
  status: QzConnectionStatus;
  messageAr: string;
  errorMessage?: string;
  version?: string;
  connectedAt?: Date;
  detailStage?: 'websocket' | 'certificate' | 'signing' | 'ready';
}

export type PrinterRole = 'receipt' | 'barcode';

export type PrinterSetupState =
  | 'NOT_CONFIGURED'
  | 'CONNECTING'
  | 'DISCOVERING'
  | 'AWAITING_CONFIRMATION'
  | 'CONFIGURED'
  | 'PRINTER_MISSING'
  | 'DISCOVERY_ERROR'
  | 'NO_PRINTERS_FOUND';

export type MissingPrinterRole = 'receipt' | 'barcode' | 'both';

export const CURRENT_PRINTER_CONFIG_SCHEMA_VERSION = 1;

export interface DiscoveredPrinter {
  name: string;
  isDefault?: boolean;
  isVirtual?: boolean;
  suggestedRole?: 'receipt' | 'barcode' | 'virtual' | 'other';
  driverName?: string;
}

export interface PrinterValidationResult {
  valid: boolean;
  messageAr?: string;
  isVirtual?: boolean;
}

export interface PrinterSettings {
  schemaVersion: number;
  receiptPrinterName: string | null;
  receiptPaperWidthMm: number; // default: 80mm
  receiptCopies: number; // default: 1
  barcodePrinterName: string | null;
  barcodeRollSize: string; // default: '38x25-double'
  barcodeCopies: number; // default: 1
  silentPrintingEnabled: boolean; // default: true
  isConfirmed: boolean;
  configuredAt: string | null;
  lastSavedAt?: string;
}

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  schemaVersion: CURRENT_PRINTER_CONFIG_SCHEMA_VERSION,
  receiptPrinterName: null,
  receiptPaperWidthMm: 80,
  receiptCopies: 1,
  barcodePrinterName: null,
  barcodeRollSize: '38x25-double',
  barcodeCopies: 1,
  silentPrintingEnabled: true,
  isConfirmed: false,
  configuredAt: null
};

export type PrintExecutionState =
  | 'IDLE'
  | 'CONNECTING'
  | 'VERIFYING_CERTIFICATE'
  | 'CHECKING_PRINTER'
  | 'VALIDATING_PAYLOAD'
  | 'RASTERIZING'
  | 'READY'
  | 'PRINTING'
  | 'SUBMITTED'
  | 'CANCELLED'
  | 'FAILED'
  | 'PRINTER_NOT_FOUND'
  | 'PRINTER_OFFLINE'
  | 'PRINTER_PAUSED'
  | 'PAPER_OUT'
  | 'TIMEOUT'
  | 'DISCONNECTED';

export interface PrePrintValidationResult {
  valid: boolean;
  state?: PrintExecutionState;
  printerName: string;
  messageAr: string;
  isVirtual?: boolean;
}

export interface PrintJobResult {
  success: boolean;
  state?: PrintExecutionState;
  jobId?: string;
  printerName: string;
  messageAr: string;
  error?: string;
}
