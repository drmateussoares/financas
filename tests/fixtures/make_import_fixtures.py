"""Gera arquivos FICTÍCIOS para testar os importadores (nenhum dado real)."""
import datetime as dt, os
from openpyxl import Workbook
D = os.path.dirname(os.path.abspath(__file__))
# Fatura no layout "Fatura aberta" do Itaú
wb = Workbook(); ws = wb.active; ws.title = 'Fatura'
ws.append(['Cartão', 'Vencimento', 'Valor (parcial)']); ws.append(['Exemplo final 0000', dt.datetime(2027, 1, 10), 1350.5]); ws.append([])
ws.append(['Data', 'Lançamento', 'Parcelamento', 'Valor', 'Número final'])
ws.append([dt.datetime(2026, 12, 2), 'SUPERMERCADO EXEMPLO', '', 250.5, '0000'])
ws.append([dt.datetime(2026, 12, 3), 'LOJA FICTICIA', 'Parcela 2 de 5', 100, '0000'])
ws.append([dt.datetime(2026, 12, 4), 'POSTO EXEMPLO', '', 1000, '0000'])
ws.append([dt.datetime(2026, 12, 5), 'PAGAMENTO EFETUADO', '', -500, '0000'])
ws.append(['', 'Subtotal', '', 850.5, ''])
wb.save(os.path.join(D, 'fatura-ficticia.xlsx'))
# Livro de NFS-e (colunas de tomador são fictícias e NÃO devem ser importadas)
wb = Workbook(); ws = wb.active; ws.title = 'Notas'
ws.append(['Relatório de notas — exemplo']); ws.append(['Dt. Emissão', 'Nº Doc.', 'Natureza da Operação', 'Tomador', 'CPF/CNPJ Tomador', 'Valor Doc.'])
ws.append(['05/11/2026', '101', 'Tributação no município', 'PACIENTE FICTICIO UM', '000.000.000-00', 500])
ws.append(['06/11/2026', '102', 'Tributação no município', 'PACIENTE FICTICIO DOIS', '000.000.000-00', 700])
ws.append(['07/11/2026', '103', 'Anulada', 'PACIENTE FICTICIO TRES', '000.000.000-00', 300])
ws.append([dt.datetime(2026, 10, 9), '100', 'Tributação no município', 'PACIENTE FICTICIO QUATRO', '000.000.000-00', 1000])
wb.save(os.path.join(D, 'notas-ficticias.xlsx'))
open(os.path.join(D, 'extrato-ficticio.ofx'), 'w').write("""OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201120000<TRNAMT>-45.90<FITID>F1<MEMO>FARMACIA EXEMPLO</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261202120000<TRNAMT>1200.00<FITID>F2<MEMO>PIX RECEBIDO EXEMPLO</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>
""")
print('ok')
