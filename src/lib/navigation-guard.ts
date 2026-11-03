/** Destino pedindo saída da tela atual. */
export type PendingNavigation =
  | { kind: "href"; href: string }
  | { kind: "back" };

/**
 * Retorna true se a navegação foi bloqueada (o guard abre o diálogo).
 * Usado por botões programáticos (ex.: Voltar) que não passam por <a href>.
 */
type BlockHandler = (nav: PendingNavigation) => boolean;

let blockHandler: BlockHandler | null = null;

export function setNavigationBlockHandler(handler: BlockHandler | null) {
  blockHandler = handler;
}

export function blockIfGuarded(nav: PendingNavigation): boolean {
  return blockHandler?.(nav) === true;
}
