"""Gera PDFs FICTÍCIOS no mesmo layout dos documentos reais (nenhum dado real)."""
import os
from reportlab.pdfgen import canvas
D = os.path.dirname(os.path.abspath(__file__))
def doc(name, pages):
    c = canvas.Canvas(os.path.join(D, name), pagesize=(595, 842))
    for rows in pages:
        for y, toks in rows:
            for x, s in toks:
                c.setFont('Helvetica', 7); c.drawString(x, y, s)
        c.showPage()
    c.save()
# Contracheque mensal (layout JF/TRF1)
doc('contracheque-ficticio.pdf', [[
 (823, [(58, 'PODER JUDICIÁRIO')]), (814, [(57, 'JUSTICA FEDERAL DE 1A INSTANCIA XX')]), (806, [(298, 'JANEIRO/2027')]), (805, [(58, 'Demonstrativo de Pagamento')]),
 (784, [(60, 'PESSOA EXEMPLO')]), (729, [(13, 'JFXX - FOLHA ORDINÁRIA DO MÊS DE JANEIRO/2027')]),
 (684, [(19, 'Rubrica'), (47, 'Descrição'), (183, 'Sequência'), (222, 'Mês/Ano'), (252, 'Tipo'), (278, 'Prazo'), (337, 'Valor')]),
 (673, [(18, '111101'), (48, 'VENCIMENTO EXEMPLO'), (205, '1'), (220, '01/2027'), (255, 'R'), (283, 'PER'), (350, '10.000,00')]),
 (662, [(18, '129005'), (48, 'AUXÍLIO-ALIMENTAÇÃO'), (205, '1'), (220, '02/2027'), (255, 'R'), (283, '001'), (350, '1.000,00')]),
 (651, [(18, '511001'), (48, 'IMPOSTO DE RENDA'), (205, '1'), (220, '01/2027'), (255, 'D'), (283, 'PER'), (350, '2.000,00')]),
 (641, [(220, '01/2027')]), (640, [(18, '511172'), (48, 'PSS PREVID. EXEMPLO'), (205, '1'), (255, 'D'), (283, 'PER'), (350, '1.100,00')]),
 (629, [(18, '523035'), (48, 'FUNPRESP-JUD EXEMPLO'), (205, '1'), (220, '01/2027'), (255, 'D'), (283, 'PER'), (359, '500,00')]),
 (618, [(18, '526002'), (48, 'BB - EMPRÉSTIMO'), (197, '504'), (220, '01/2027'), (255, 'D'), (283, '011'), (350, '1.000,00')]),
 (321, [(15, 'Data da Impressão'), (117, 'Bruto'), (216, 'Descontos'), (316, 'Líquido')]),
 (313, [(12, '10/01/2027'), (159, '11.000,00'), (255, '4.600,00'), (357, '6.400,00')])]])
# Gratificação natalina
doc('natalina-ficticia.pdf', [[
 (823, [(58, 'PODER JUDICIÁRIO')]), (805, [(58, 'Demonstrativo de Pagamento')]),
 (390, [(63, 'Contracheque: JFXX - FOLHA DE GRATIFICAÇÃO NATALINA 2026 - SERVIDOR')]),
 (360, [(54, 'Rubrica'), (99, 'Descrição'), (431, 'Tipo'), (500, 'Valor')]),
 (330, [(54, '112015'), (99, 'GRAT. NATALINA EXEMPLO'), (373, '1'), (431, 'R'), (459, '001'), (500, '8.000,00')]),
 (304, [(54, '511003'), (99, 'IRRF/GRATIFICAÇÃO NATALINA'), (373, '1'), (431, 'D'), (459, 'PER'), (500, '1.500,00')]),
 (290, [(54, '513002'), (99, 'COMPENS. ADIANT. EXEMPLO'), (373, '1'), (431, 'D'), (459, '001'), (500, '3.500,00')]),
 (209, [(55, 'Data da Impressão'), (248, 'Bruto'), (347, 'Descontos'), (459, 'Líquido')]),
 (199, [(55, '01/12/2026'), (248, '8.000,00'), (347, '5.000,00'), (459, '3.000,00')])]])
# Fatura de cartão (layout Itaú, duas colunas)
doc('fatura-itau-ficticia.pdf', [
 [(752, [(513, 'Exemplo')]), (737, [(121, 'PESSOA EXEMPLO'), (451, 'Resumo da fatura em R$')]), (681, [(358, 'L'), (365, 'Lançamentos atuais'), (527, '1.400,00')]),
  (668, [(234, 'Vencimento: 10/02/2027')]), (667, [(365, 'Total desta fatura'), (526, '1.400,00')]), (661, [(244, 'Emissão: 03/02/2027')]),
  (340, [(92, 'Banco Itaú S.A.')])],
 [(719, [(133, 'Pagamentos efetuados'), (351, 'Lançamentos: compras e saques')]), (708, [(133, 'DATA'), (289, 'VALOR EM R$'), (351, 'DATA'), (379, 'ESTABELECIMENTO'), (507, 'VALOR EM R$')]),
  (699, [(133, '10/01'), (161, 'PAGAMENTO'), (301, '-900,00'), (351, '15/12'), (379, 'LOJA EXEMPLO 02/05'), (531, '100,00')]),
  (690, [(379, 'outros CIDADE')]), (687, [(133, 'Total dos pagamentos'), (296, '-900,00')]),
  (680, [(351, '20/01'), (379, 'POSTO FICTICIO'), (530, '1.000,00')]), (671, [(379, 'veículos CIDADE')]),
  (660, [(133, 'Lançamentos: compras e saques')]), (639, [(133, 'DATA'), (161, 'ESTABELECIMENTO'), (289, 'VALOR EM R$')]),
  (630, [(133, '05/01'), (161, 'MERCADO FICTICIO'), (314, '300,00')]), (617, [(161, 'supermercado CIDADE')]),
  (600, [(351, 'Compras parceladas - próximas faturas')]), (590, [(351, '15/12'), (379, 'LOJA EXEMPLO 03/05'), (531, '100,00')])]])
# Extrato de operação (layout BB)
kv = [('Operacao..', '123456789 EXEMPLO'), ('Modalidade', '2882 CONSIGNACAO EXEMPLO'), ('Data do contrato...', '10/01/2025'), ('Taxa de juros......', '1,50% a.m.  19,56% a.a.'),
      ('Qt.prestacoes......', '24'), ('Dia do debito......', '20'), ('Vl. solicitado.....', '18.000,00'), ('Vl. financiado.....', '19.000,00'), ('Vl. base prestacao.', '1.000,00'),
      ('Data de vencimento.', '20/12/2027'), ('Custo efet. AM(%)..', '1,60'), ('Custo efet. AA(%)..', '20,98'), ('Vl. total parcelas.', '24.000,00'),
      ('Situacao operacao.', 'NO VENCIMENTO'), ('Qt.Parcelas em ser', '12'), ('Proximo vencimento', '20/01/2027'), ('Vl. prox.prestacao', '1.000,00'), ('Saldo devedor.....', '10.900,00'), ('Posicao em........', '05/01/2027')]
rows = [(766, [(120, 'Credito Direto ao Consumidor')]), (754, [(144, 'Extrato de Operacao')])]
y = 700
for k, v in kv: rows.append((y, [(60, k + ': ' + v)])); y -= 12
doc('extrato-bb-ficticio.pdf', [rows])
# DDC — Documento Descritivo de Crédito (layout BB: pares rótulo | valor na mesma linha)
pairs = [[('Nome', 'PESSOA EXEMPLO'), ('Posição', '05/01/2027'), ('Modalidade', 'EMPRESTIMOS')],
 [('Descrição da modalidade', 'CREDITO PESSOAL-COM CONSIGNACAO EXEMPLO'), ('N.º do contrato', '987654321')],
 [('Data do contrato', '10/02/2024'), ('Primeiro vencimento', '20/03/2024'), ('Último vencimento', '20/02/2030')],
 [('Data do próximo vencimento', '20/01/2027'), ('Dia do débito', '20'), ('Situação da operação', 'NORMAL')],
 [('Sistema de pagamento', 'PRICE'), ('Prazo', '72'), ('Qtd parcelas da operação', '72')],
 [('Qtde. de parcelas em ser', '38'), ('Qtde. de parcelas em atraso', ''), ('Valor da parcela', '1.000,00')],
 [('Soma das prestações', '72.000,00'), ('Valor solicitado', '45.000,00'), ('Valor financiado', '46.500,00')],
 [('Custo Efetivo Total-CET a.m.', '1,40'), ('Custo Efetivo Total-CET a.a.', '18,16')],
 [('Taxa de juros a.m', '1,30'), ('Taxa de juros nominal a.a', '15,60'), ('Taxa de juros efetiva a.a.', '16,77')],
 [('Saldo liquidação antecipada', '30.123,45'), ('Valor total pago', '34.000,00')]]
rows = [(800, [(40, 'DDC - Documento Descritivo de Crédito')])]; y = 760
for line in pairs:
    toks = []; x = 30
    for k, v in line:
        toks.append((x, k)); x += 120
        if v: toks.append((x, v)); x += 70
    rows.append((y, toks)); y -= 14
rows.append((y - 10, [(40, 'Cronograma de prestações (Valores em R$)')]))
doc('ddc-ficticio.pdf', [rows])
# extrato do Mercado Pago (descrição em várias linhas em volta do número da operação) — tudo fictício
mp = [('01-12-2026', ['Pix enviado Fornecedor', 'Modelo Ltda'], '100000000001', '-500,00', '1.500,00'), ('03-12-2026', ['Liberação de dinheiro'], '100000000002', '1.000,00', '2.500,00'), ('03-12-2026', ['Liberação de dinheiro'], '100000000003', '1.000,00', '3.500,00'),
  ('05-12-2026', ['Pagamento com Pix', 'EMPRESA EXEMPLO DE', 'TECNOLOGIA LTDA.'], '100000000004', '-80,50', '3.419,50'), ('07-12-2026', ['Dinheiro reservado Viagem', 'da turma'], '100000000005', '-2.000,00', '1.419,50'), ('18-12-2026', ['Pix enviado Pessoa', 'Exemplo da Silva'], '100000000006', '-1.419,50', '0,00')]
rows = [(800, [(400, '1/1')]), (780, [(40, 'EXTRATO DE CONTA')]), (766, [(40, 'EMPRESA FICTICIA LTDA')]), (752, [(40, 'CPF/CNPJ: 00000000000000 Agência: 1 Conta: 00000001234')]), (738, [(40, 'Periodo: De 01-12-2026 al 26-12-2026')]),
  (724, [(40, 'Saldo inicial: R$ 2.000,00')]), (710, [(40, 'Entradas: R$ 2.000,00')]), (696, [(40, 'Saidas: R$ -4.000,00')]), (670, [(40, 'DETALHE DOS MOVIMENTOS')]), (655, [(40, 'Data'), (89, 'Descrição'), (197, 'ID da operação'), (300, 'Valor'), (370, 'Saldo')])]; y = 625
for d, desc, i, v, b in mp:
    n = len(desc); L = [(y + 12 * (n - 1) / 2 - 12 * k, t) for k, t in enumerate(desc)]
    for yy, t in L:
        if abs(yy - y) > 1: rows.append((yy, [(89, t)]))
    rows.append((y, [(40, d)] + [(89, t) for yy, t in L if abs(yy - y) <= 1] + [(197, i), (293, 'R$ ' + v), (364, 'R$ ' + b)])); y -= 46
rows += [(y, [(300, 'Saldo final: R$ 0,00')]), (y - 40, [(40, 'Mercado Pago Instituição de Pagamento Ltda.')])]
rows.sort(key=lambda r: -r[0])
doc('extrato-mp-ficticio.pdf', [rows])
print('ok')

# fatura fictícia protegida por senha (como as do Itaú) — senha de teste: 1234
from pypdf import PdfReader, PdfWriter
_w = PdfWriter(clone_from=PdfReader(os.path.join(os.path.dirname(__file__), 'fatura-itau-ficticia.pdf')))
_w.encrypt(user_password='1234', owner_password='dono-teste', algorithm='AES-128')
with open(os.path.join(os.path.dirname(__file__), 'fatura-itau-ficticia-senha.pdf'), 'wb') as f: _w.write(f)
print('ok senha')

# guia de ISS fictícia (código de barras inventado, com dígitos de conferência válidos)
doc('guia-iss-ficticia.pdf', [[
 (800, [(40, 'Governo Exemplo')]), (780, [(200, 'DOCUMENTO DE ARRECADAÇÃO - DAR')]), (760, [(40, 'EMPRESA EXEMPLO LTDA'), (300, '11.111.111/0001-11')]),
 (740, [(40, 'Vencimento'), (100, '21/12/2026')]), (720, [(40, 'Ref. a 11/2026 ISSQN Prest. Serv. Próprio'), (300, '200,00')]), (700, [(40, 'Linha Digitável :'), (120, '85640000002-7 00001234567-4 89012345678-6 90123456789-8')])]])
