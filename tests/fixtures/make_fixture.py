"""Gera tests/fixtures/sintetico.json — DADOS 100% FICTÍCIOS, valores redondos, para testes públicos."""
import json, os
it=lambda d,t,v,b,**k: dict(desc=d,type=t,value=v,behavior=b,**k)
state=dict(schemaVersion=1, meta=dict(seedLoaded=True),
 profile=dict(name='Pessoa Exemplo',birthDate='1990-01-01',retireYM='2055-01',partnerName='Parceiro Exemplo',city='Cidade Exemplo'),
 assumptions=dict(salaryGrowthPct=0,salaryGrowthStartYM='2027-01',irMarginalPct=27.5,medGrowthPct=0,medTaxPct=10,medScenario='real',
   medScenarios=dict(cons=10000,real=20000,otim=30000),inflationPct=None,investReturnPct=None,variableBudget=None,includeVariableBudget=False,emergencyTarget=5000,partnerSettlementDay=20),
 payslips=[dict(id='ps1',comp='2026-12',payDay=20,items=[it('Vencimento','R',10000,'cresce'),it('Auxílio','R',1000,'fixo',taxable=False),
   it('Imposto de renda','D',2000,'ir'),it('Previdência','D',1100,'fixo'),it('Consignado 1','D',1000,'emprestimo',debtId='cons1')])],
 medBaseline=dict(monthlyGross=20000), medFiscal=[dict(ym='2026-10',gross=21000),dict(ym='2026-11',gross=19000)],
 expenses=[dict(id='e-aluguel',name='Aluguel',category='moradia',amount=5000,dueDay=5,scope='compartilhado',partnerShare=2000,growth='aluguel'),
           dict(id='e-energia',name='Energia elétrica',category='contas',amount=300,dueDay=15,scope='pessoal',partnerShare=0,growth='inflacao')],
 debts=[dict(id='cons1',name='Consignado Exemplo',kind='consignado',payroll=True,payment=1000,dueDay=20,nextDue='2026-12-20',remaining=12,rateMonthlyPct=1.0,cetAnnualPct=13.0),
        dict(id='fin1',name='Financiamento Exemplo',kind='financiamento',payroll=False,payment=2000,dueDay=10,nextDue='2027-01-10',remaining=24,rateMonthlyPct=1.5,cetAnnualPct=20.0,balance=40000,balanceDate='2026-12-15'),
        dict(id='terc',name='Compromisso de terceiro',kind='terceiro',thirdParty=True,payment=500,dueDay=5,nextDue='2027-01-05',remaining=6)],
 consortia=[dict(id='cs1',name='Consórcio Exemplo',credit=100000,payment=500,total=120,paid=20,remaining=100,dueDay=10,nextDue='2027-01-10')],
 cards=[dict(id='c1',name='Cartão Exemplo',limit=10000,used=3000,closingDay=3,dueDay=10)],
 cardInvoices=[dict(id='i1',cardId='c1',ym='2027-01',amount=1200,status='aberta',dueDate='2027-01-10')],
 cardItems=[dict(id='ci1',cardId='c1',desc='Compra parcelada',amount=300,n=2,total=4,ym='2027-01')],
 accounts=[dict(id='a1',name='Banco',kind='conta',balance=10000),dict(id='a2',name='Corretora',kind='corretora',balance=5000)],
 investments=[dict(id='inv1',name='Renda fixa',cls='rf_pos',value=20000,invested=18000),dict(id='inv2',ticker='AAAA3',name='Ação',cls='rv_br',qty=100,avgPrice=10,price=12,value=1200)],
 assets=[dict(id='car',name='Carro',kind='veiculo',value=50000)],
 shared=dict(entries=[dict(id='s1',date='2027-01-03',desc='Mercado',total=600,payer='eu',pctMe=50)],transfers=[dict(id='t1',date='2027-01-20',dir='in',value=2300)]),
 extraIncomes=[dict(id='x1',date='2027-03-20',desc='Extra',value=1500,status='previsto')],
)
out=os.path.join(os.path.dirname(__file__),'sintetico.json')
json.dump(dict(format='mfin-seed',v=1,description='Dados fictícios para testes',state=state),open(out,'w'),ensure_ascii=False,indent=1); print('ok',out)
