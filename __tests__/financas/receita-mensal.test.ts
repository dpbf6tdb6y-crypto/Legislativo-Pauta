import { describe, expect, it } from 'vitest';
import { anoMesDeHoje, totalizadorPorMes } from '@/lib/financas/painel/fiscal';

const l = (mes: number, contaCod: string) => ({ ano: 2026, mes, contaCod });

describe('totalizadorPorMes', () => {
  it('nas deduções devolve uma linha por mês, a de cima (90000000000), em qualquer ordem', () => {
    const r = totalizadorPorMes([l(1, '91000000000'), l(1, '90000000000'), l(2, '90000000000'), l(2, '91000000000')], '9');
    expect(r.map((x) => [x.mes, x.contaCod])).toEqual([[1, '90000000000'], [2, '90000000000']]);
  });
  it('usa 91000000000 quando a 90000000000 não veio', () => {
    expect(totalizadorPorMes([l(3, '91000000000')], '9')).toEqual([l(3, '91000000000')]);
  });
  it('separa os blocos', () => {
    expect(totalizadorPorMes([l(1, '1000000000'), l(1, '2000000000'), l(1, '90000000000')], '1')).toEqual([l(1, '1000000000')]);
  });
});

describe('anoMesDeHoje', () => {
  it('usa o horário de Brasília na virada do ano', () => {
    expect(anoMesDeHoje(new Date('2027-01-01T01:00:00Z'))).toEqual({ ano: 2026, mes: 12 });
  });
});
