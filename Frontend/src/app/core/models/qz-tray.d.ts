/**
 * TypeScript Type Definitions for QZ Tray 2.x JavaScript Client Library
 * Younes Perfumes & Cosmetics POS System
 */

declare module 'qz-tray' {
  export namespace websocket {
    export function connect(options?: ConnectOptions): Promise<void>;
    export function disconnect(): Promise<void>;
    export function isActive(): boolean;
    export function getConnectionInfo(): any;
    export function setClosedCallbacks(callback: (evt?: any) => void): void;
    export function setErrorCallbacks(callback: (evt?: any) => void): void;
  }

  export namespace security {
    export function setCertificatePromise(
      promiseFn: (resolve: (cert: string) => void, reject: (err: any) => void) => void,
      options?: { rejectOnFailure?: boolean }
    ): void;
    export function setSignatureAlgorithm(algorithm: string): void;
    export function setSignaturePromise(
      promiseFn: (toSign: string) => (resolve: (signature: string) => void, reject: (err: any) => void) => void | Promise<string>
    ): void;
  }

  export namespace printers {
    export function find(query?: string): Promise<string[] | string>;
    export function getDefault(): Promise<string>;
    export function getDetails(printer?: string): Promise<any>;
  }

  export namespace configs {
    export function create(printer: string, options?: PrintConfigOptions): PrintConfig;
  }

  export function print(config: PrintConfig, data: PrintData[]): Promise<void>;

  export const version: string;

  export interface ConnectOptions {
    host?: string;
    usingSecure?: boolean;
    protocol?: {
      insecure?: string;
      secure?: string;
    };
    port?: {
      insecure?: number[];
      secure?: number[];
    };
    retries?: number;
    delay?: number;
    keepAlive?: number;
  }

  export interface PrintConfigOptions {
    copies?: number;
    size?: { width?: number; height?: number };
    units?: 'in' | 'cm' | 'mm' | 'px';
    margins?: number | { top?: number; right?: number; bottom?: number; left?: number };
    scaleContent?: boolean;
    rasterize?: boolean | 'pixel' | 'svg';
    colorType?: 'color' | 'grayscale' | 'blackwhite';
    density?: number | string;
    rotation?: number;
    altPrinting?: boolean;
    encoding?: string;
    jobName?: string;
  }

  export interface PrintConfig {
    printer: string;
    options: PrintConfigOptions;
    reconfigure(options: PrintConfigOptions): void;
  }

  export interface PrintData {
    type?: 'raw' | 'pixel' | 'pdf' | 'image' | 'html';
    format?: 'plain' | 'base64' | 'hex' | 'file' | 'html' | 'image' | 'pdf' | 'command' | string;
    flavor?: 'plain' | 'base64' | 'hex' | 'file' | 'xml' | string;
    data: string | object[];
    options?: any;
  }
}
