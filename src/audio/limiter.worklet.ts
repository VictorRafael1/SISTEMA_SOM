import { Limitador } from './limiter-core';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort; }
declare function registerProcessor(nome: string, classe: unknown): void;

class LimitadorProcessor extends AudioWorkletProcessor {
  private lim = new Limitador(sampleRate);
  private blocos = 0;

  static get parameterDescriptors() {
    return [{ name: 'teto', defaultValue: 0.89, minValue: 0.05, maxValue: 1, automationRate: 'k-rate' }];
  }

  process(entradas: Float32Array[][], saidas: Float32Array[][], p: Record<string, Float32Array>) {
    this.lim.processar(entradas[0] ?? [], saidas[0], p.teto[0]);
    if (++this.blocos % 16 === 0) this.port.postMessage(this.lim.reducao);
    return true;
  }
}

registerProcessor('limitador', LimitadorProcessor);
