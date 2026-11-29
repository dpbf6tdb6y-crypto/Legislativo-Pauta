// Siglas da tabela de contas da Receita, conferidas com os nomes reais do arquivo de exemplo do portal.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { siglaDaConta, siglasDasContas } from '@/lib/financas/painel/siglas';

const xml = readFileSync(path.join(process.cwd(), 'scripts/fazenda-atualizador/tests/fixtures/receitas_2026-10.xml'), 'utf8');
const campo = (b: string, n: string) => b.match(new RegExp(`<${n}>([^<]*)</${n}>`))?.[1] ?? '';
const todas = xml.split(/<SDTReceitaOrcamento xmlns/).slice(1).map((b) => ({
  cod: campo(b, 'ReceitaOrcContaCod'), nome: campo(b, 'ReceitaOrcContaNome'), pai: campo(b, 'ReceitaOrcContaCodPai'), v: Number(campo(b, 'ArrecadadoAteMes')),
}));
const pais = new Set(todas.map((c) => c.pai));
const folhas = todas.filter((c) => !pais.has(c.cod) && c.v !== 0);
const de = (cod: string) => { const c = folhas.find((x) => x.cod === cod)!; return siglaDaConta(c.cod, c.nome); };

describe('siglas das contas de receita', () => {
  it('toda conta com valor no exemplo tem rótulo', () => {
    expect(folhas.length).toBeGreaterThan(80);
    expect(folhas.filter((c) => !siglaDaConta(c.cod, c.nome)).map((c) => `${c.cod} ${c.nome}`)).toEqual([]);
  });

  it('dentro de cada categoria os rótulos não se repetem', () => {
    for (const bloco of ['1', '2', '9']) {
      const rotulos = folhas.filter((c) => c.cod.startsWith(bloco)).map((c) => siglaDaConta(c.cod, c.nome));
      expect(rotulos.filter((r, i) => rotulos.indexOf(r) !== i)).toEqual([]);
    }
  });

  it('principais contas', () => {
    expect(['1114511100', '1721500100', '1712510100', '1112530100', '1711511100', '1751500100', '1112500100', '1721510100', '1113031100'].map(de))
      .toEqual(['ISSQN', 'ICMS', 'CFEM', 'ITBI', 'FPM', 'FUNDEB', 'IPTU', 'IPVA', 'IRRF · trabalho']);
  });

  it('separa multas e dívida ativa pelo código, mesmo com o nome cortado pelo portal', () => {
    expect(['1112500200', '1112500300', '1112500400', '1112530300', '1112530400'].map(de))
      .toEqual(['IPTU · multas e juros', 'IPTU · dívida ativa', 'IPTU · dív. ativa, multas', 'ITBI · dívida ativa', 'ITBI · dív. ativa, multas']);
  });

  it('deduções dizem o que fazem com o valor', () => {
    expect(de('91721500105')).toBe('Ded. FUNDEB · ICMS');
    expect(de('91112530202')).toBe('Restituição · ITBI · multas e juros');
    expect(de('91721520106')).toBe('Compensação · IPI');
  });

  it('conta desconhecida fica sem rótulo; rótulos iguais ganham o fim do código', () => {
    expect(siglaDaConta('1999999100', 'RECEITA NOVA QUALQUER')).toBeNull();
    expect(siglasDasContas([{ cod: '1721500100', nome: 'COTA-PARTE DO ICMS' }, { cod: '1721509100', nome: 'COTA-PARTE DO ICMS' }]))
      .toEqual(['ICMS (…00100)', 'ICMS (…09100)']);
  });
});
