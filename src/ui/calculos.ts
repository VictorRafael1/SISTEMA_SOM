/** Impedância de falantes iguais: `serie` em série por grupo, `paralelo` grupos em paralelo. */
export const impedancia = (ohms: number, serie: number, paralelo: number) => (ohms * serie) / paralelo;
export const tensaoRms = (watts: number, ohms: number) => Math.sqrt(watts * ohms);
/** Corrente estimada na bateria (A). */
export const correnteBateria = (wattsRms: number, rendimento = 0.7, volts = 12.6) => wattsRms / (rendimento * volts);
