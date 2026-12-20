caps=[40,45,50,60,70,80]
extra=[0.5,1,2,5,10,20,30,50,100,200]
hours=[("8 h",8),("24 h",24),("3 d",72),("7 d",168),("15 d",360),("30 d",720)]
sc={"Favorável":dict(soh=0.90,ft=1.0,soc0=0.90,socmin=0.50,base=20),
    "Típico":dict(soh=0.80,ft=0.90,soc0=0.80,socmin=0.55,base=30),
    "Adverso":dict(soh=0.65,ft=0.75,soc0=0.70,socmin=0.60,base=50)}
def usable(c,p): return c*p['soh']*p['ft']*(p['soc0']-p['socmin'])
out=[]
out.append("### Tabela A — carga retirada só pelo consumo extra (Ah)\n")
out.append("| Extra | "+" | ".join(h for h,_ in hours)+" |")
out.append("|---|"+"---|"*len(hours))
for e in extra:
    out.append(f"| {str(e).replace('.',',')} mA | "+" | ".join(f"{e*t/1000:.3f}".replace('.',',') for _,t in hours)+" |")
for name,p in sc.items():
    out.append(f"\n### Dias até provável falha de partida — cenário {name.lower()} (SoH {p['soh']:.0%}, fator temperatura {p['ft']}, carga inicial {p['soc0']:.0%}, mínimo para partir {p['socmin']:.0%}, consumo original do carro {p['base']} mA)\n")
    out.append("| Bateria | Reserva útil (Ah) | Só o carro | "+" | ".join(f"+{str(e).replace('.',',')} mA" for e in extra)+" |")
    out.append("|---|---|---|"+"---|"*len(extra))
    for c in caps:
        u=usable(c,p)
        row=[f"{c} Ah",f"{u:.1f}".replace('.',','),f"{u*1000/p['base']/24:.1f}".replace('.',',')]
        for e in extra: row.append(f"{u*1000/(p['base']+e)/24:.1f}".replace('.',','))
        out.append("| "+" | ".join(row)+" |")
# percent of usable reserve consumed by extra only, typical, 60Ah
open('/tmp/aud/bat_tables.md','w').write("\n".join(out))
import csv
with open('/tmp/aud/consumo-bateria-matriz.csv','w',newline='') as f:
    w=csv.writer(f,delimiter=';')
    w.writerow(["cenario","bateria_Ah","reserva_util_Ah","consumo_carro_mA","extra_mA","horizonte","Ah_extra","Ah_total","pct_reserva_usada_total","pct_reserva_usada_so_extra","dias_ate_falha_partida"])
    for name,p in sc.items():
        for c in caps:
            u=usable(c,p)
            for e in extra:
                for h,t in hours:
                    ae=e*t/1000; at=(p['base']+e)*t/1000
                    w.writerow([name,c,round(u,2),p['base'],e,h,round(ae,3),round(at,3),round(100*at/u,1),round(100*ae/u,1),round(u*1000/(p['base']+e)/24,1)])
