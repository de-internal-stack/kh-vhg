// Globals defined by the classic script public/legacy/app.js (the ported prototype UI).
/* eslint-disable no-var */
declare const USERS: Record<string, unknown>[];
declare const POS: Record<string, unknown>[];
declare var ME: { id: string; name: string; role: string } | null;
declare var CURRENT_PAGE: string;
declare function doLogin(): void;
declare function doLogout(): void;
declare function navigate(page: string): void;
declare function toast(msg: string, type?: string): void;
declare function openModal(html: string): void;
declare function closeModal(e?: unknown): void;
declare function esc(s: unknown): string;
declare function setPage(title: string, html: string, actions?: string): void;
declare function renderSidebar(): void;
declare function canEditTask(ins: unknown): boolean;
declare function can(action: string): boolean;
declare function refreshAll(): void;
