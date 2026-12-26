/**
 * Limitador com antecipação (look-ahead): o ganho já caiu quando o pico chega,
 * então a saída não passa do teto.
 */
export class Limitador {
  private readonly tam: number;
  private readonly atraso: Float32Array[];
  private readonly minimos: { n: number; g: number }[] = [];
  private readonly media: Float32Array;
  private soma: number;
  private segura = 1;
  private n = 0;
  private readonly soltura: number;
  reducao = 1;

  constructor(taxa: number, canais = 2, antecipacao = 0.005, soltura = 0.15) {
    this.tam = Math.max(2, Math.round(taxa * antecipacao));
    this.atraso = Array.from({ length: canais }, () => new Float32Array(this.tam));
    this.media = new Float32Array(this.tam).fill(1);
    this.soma = this.tam;
    this.soltura = 1 - Math.exp(-1 / (taxa * soltura));
  }

  processar(entrada: Float32Array[], saida: Float32Array[], teto: number): void {
    const quadros = saida[0]?.length ?? 0;
    let menor = 1;
    for (let i = 0; i < quadros; i++) {
      let pico = 0;
      for (let c = 0; c < this.atraso.length; c++) pico = Math.max(pico, Math.abs(entrada[c]?.[i] ?? 0));
      const preciso = pico > teto ? teto / pico : 1;

      // menor ganho necessário dentro da janela
      while (this.minimos.length && this.minimos[this.minimos.length - 1].g >= preciso) this.minimos.pop();
      this.minimos.push({ n: this.n, g: preciso });
      if (this.minimos[0].n <= this.n - this.tam) this.minimos.shift();
      const min = this.minimos[0].g;

      this.segura = min < this.segura ? min : this.segura + (min - this.segura) * this.soltura;

      // média móvel: transforma o degrau em rampa
      const pos = this.n % this.tam;
      this.soma += this.segura - this.media[pos];
      this.media[pos] = this.segura;
      const ganho = Math.min(1, this.soma / this.tam);
      menor = Math.min(menor, ganho);

      const leitura = (this.n + 1) % this.tam;
      for (let c = 0; c < this.atraso.length; c++) {
        this.atraso[c][pos] = entrada[c]?.[i] ?? 0;
        const v = this.atraso[c][leitura] * ganho;
        if (saida[c]) saida[c][i] = Math.max(-teto, Math.min(teto, v));
      }
      this.n++;
    }
    this.reducao = menor;
  }
}
