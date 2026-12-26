/**
 * Transforma a energia do grave (0..1) na altura da luz (0..1).
 * Acompanha o piso e o teto recentes para a batida aparecer em qualquer volume:
 * sobe na hora e cai rápido, como na mesa iluminada.
 */
export function criarPulso() {
  let piso = 0;
  let teto = 0;
  let nivel = 0;
  return (energia: number, dt: number): number => {
    const e = Math.max(0, Math.min(1, energia));
    piso = e < piso ? e : piso + (e - piso) * Math.min(1, dt * 0.8);
    teto = e > teto ? e : teto - (teto - e) * Math.min(1, dt * 0.5);
    const faixa = teto - piso;
    // som contínuo (tom, sirene) não tem batida: usa a própria energia
    const alvo = e < 0.05 ? 0 : faixa > 0.08 ? (e - piso) / faixa : e;
    nivel = alvo > nivel ? alvo : Math.max(alvo, nivel - dt * 6);
    return Math.max(0, Math.min(1, nivel));
  };
}
