import { motor, podeCapturar } from '../audio/engine';
import { avisar } from './dom';

/** Liga ou desliga o som das plataformas na mesa, explicando o que der errado. */
export async function alternarOnline() {
  if (motor.onlineLigado) return motor.desligarOnline();
  if (!podeCapturar()) return avisar('Só o Chrome ou o Edge no computador conseguem passar as plataformas pela mesa.');
  try {
    await motor.ligarOnline();
    avisar('Plataforma ligada na mesa, canal 6');
  } catch (e) {
    const motivo = (e as Error).message;
    avisar(motivo === 'sem áudio' ? 'Marque "Compartilhar áudio da aba" e tente de novo.'
      : motivo === 'escolha uma aba' ? 'Escolha a ABA da plataforma, não a tela nem a janela.'
      : 'Ligação cancelada.');
  }
}
