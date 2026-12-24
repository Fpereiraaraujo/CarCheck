/** Economia de dados ligada ou rede muito lenta: ficam as fotos, sem baixar o 3D. */
export function photosOnly(): boolean {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return !!connection?.saveData || !!connection?.effectiveType?.includes('2g');
}

/**
 * Chama `then` uma vez, antes de `el` aparecer: na primeira pausa de `rest` ms depois que a pessoa
 * começou a rolar, porque montar 3D no meio da rolagem trava a tela. Sem pausa, quando está chegando.
 * Quem não rola não paga por isso. Devolve o cancelamento.
 */
export function beforeSeen(el: Element, rest: number, then: () => void): () => void {
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    near.disconnect();
    removeEventListener('scroll', wait);
  };
  const go = () => {
    stop();
    then();
  };
  const wait = () => {
    clearTimeout(timer);
    timer = window.setTimeout(go, rest);
  };
  const near = new IntersectionObserver((seen) => seen.at(-1)?.isIntersecting && go(), {
    rootMargin: '75% 0px',
  });
  near.observe(el);
  addEventListener('scroll', wait, { passive: true });
  return stop;
}
