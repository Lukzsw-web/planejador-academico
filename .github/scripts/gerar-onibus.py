#!/usr/bin/env python3
"""Gera transporte-onibus.json a partir do GTFS programado da SMTR-Rio (ônibus e BRT).
Uso:  python3 .github/scripts/gerar-onibus.py gtfs.zip [saida.json]
Fonte: https://dados.mobilidade.rio/gtfs/schedule (data.rio, CC BY 4.0).

Formato (compacto de propósito):
  paradas: [[nome, lat, lon]]
  linhas:  [{n: número, l: nome, t: tarifa, o: consórcio, c: 'b' BRT | 'o' ônibus | 'e' executivo,
             d: [{h: destino, p: [índices de parada], m: [minutos desde o início],
                  f: [dia útil, sábado, domingo/feriado] -> [[início, fim, intervalo]] em minutos}]}]
  Intervalo 0 = partida única. Horários acima de 1440 são da madrugada seguinte.
"""
import csv, io, json, sys, zipfile, collections

def main(zip_path, saida):
    z = zipfile.ZipFile(zip_path)
    def ler(nome):
        with z.open(nome + '.txt') as f:
            yield from csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig'))
    def minutos(h):
        a, b, c = map(int, h.split(':'))
        return a * 60 + b + c / 60

    rotas = {r['route_id']: r for r in ler('routes')}
    viagens = {t['trip_id']: t for t in ler('trips')}
    consorcios = {a['agency_id']: a['agency_name'].strip() for a in ler('agency')}
    precos = {f['fare_id']: float(f['price']) for f in ler('fare_attributes')}
    tarifa = {r['route_id']: precos[r['fare_id']] for r in ler('fare_rules') if r['fare_id'] in precos}
    frequencias = collections.defaultdict(list)
    for f in ler('frequencies'):
        frequencias[f['trip_id']].append((int(minutos(f['start_time'])), int(minutos(f['end_time'])), round(int(f['headway_secs']) / 60)))
    horarios = collections.defaultdict(list)
    for x in ler('stop_times'):
        horarios[x['trip_id']].append((int(x['stop_sequence']), x['stop_id'], minutos(x['arrival_time'])))
    pontos = {s['stop_id']: s for s in ler('stops')}
    feriados = sorted(x['date'] for x in ler('calendar_dates') if x['service_id'] == 'D_REG' and x['exception_type'] == '1')

    sentidos = collections.defaultdict(list)
    for tid, v in viagens.items():
        if tid in horarios:
            horarios[tid].sort()
            sentidos[(v['route_id'], v['direction_id'])].append(tid)

    paradas, indice = [], {}
    def parada(sid):
        if sid not in indice:
            s = pontos[sid]
            indice[sid] = len(paradas)
            paradas.append([s['stop_name'].strip(), round(float(s['stop_lat']), 5), round(float(s['stop_lon']), 5)])
        return indice[sid]

    linhas = []
    for rid in sorted(rotas, key=lambda r: (rotas[r]['route_short_name'], r)):
        r, direcoes = rotas[rid], []
        for sentido in ('0', '1'):
            ts = sentidos.get((rid, sentido))
            if not ts:
                continue
            # Trajeto do sentido: o mais frequente entre as viagens (dia útil pesa primeiro).
            contagem = collections.Counter()
            for t in ts:
                contagem[tuple(x[1] for x in horarios[t])] += 100 if viagens[t]['service_id'] == 'U_REG' else 1
            trajeto = contagem.most_common(1)[0][0]
            modelos = [t for t in ts if tuple(x[1] for x in horarios[t]) == trajeto]
            modelo = min(modelos, key=lambda t: (viagens[t]['service_id'] != 'U_REG', abs(horarios[t][0][2] - 720)))
            base = horarios[modelo][0][2]
            f = []
            for servico in ('U_REG', 'S_REG', 'D_REG'):
                janelas = set()
                for t in ts:
                    if viagens[t]['service_id'] != servico:
                        continue
                    if frequencias.get(t):
                        janelas.update(frequencias[t])
                    else:
                        ini = int(horarios[t][0][2])
                        janelas.add((ini, ini, 0))
                f.append([list(j) for j in sorted(janelas)])
            direcoes.append({'h': viagens[modelo]['trip_headsign'].strip(),
                             'p': [parada(s) for s in trajeto],
                             'm': [round(x[2] - base) for x in horarios[modelo]], 'f': f})
        if not direcoes:
            continue
        classe = 'b' if r['route_type'] == '702' else 'e' if r['route_type'] == '200' else 'o'
        linhas.append({'n': r['route_short_name'].strip(), 'l': r['route_long_name'].strip(),
                       't': tarifa.get(rid), 'c': classe, 'o': consorcios.get(r['agency_id'], ''), 'd': direcoes})

    info = next(ler('feed_info'))
    dados = {'fonte': 'GTFS SMTR-Rio (data.rio, CC BY 4.0)', 'validade': [info['feed_start_date'], info['feed_end_date']],
             'feriados': feriados, 'paradas': paradas, 'linhas': linhas}
    with open(saida, 'w', encoding='utf-8') as f:
        json.dump(dados, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(linhas)} linhas, {len(paradas)} paradas, {len(feriados)} feriados -> {saida}')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'transporte-onibus.json')
