/*
 * FarmácIA — Base química local (offline)
 * FarmaQuimicaBase v1.0.0
 *
 * Cada entrada tem: id, nome, sinônimos (sin), fórmula molecular, SMILES,
 * InChIKey (calculado pelo RDKit a partir do SMILES), categorias e o
 * método de verificação:
 *   verif:'opsin'  -> o nome sistemático (IUPAC) foi convertido em estrutura
 *                     pelo OPSIN 2.10.0 e o InChIKey coincidiu com o do SMILES;
 *   verif:'manual' -> SMILES conferido pelo RDKit (válido, fórmula coerente),
 *                     sem nome IUPAC equivalente (sais/íons, HCl).
 * NENHUM identificador do PubChem (CID) foi gravado: não havia rede para
 * conferi-los. Veja QUIMICA_DEPENDENCIAS.md.
 *
 * Quando a substância não estiver aqui, a FarmácIA diz que não conseguiu
 * identificar. Nunca se inventa estrutura.
 */
(function (root) {
  'use strict';
  var ENTRADAS = [
  {"id":"metano","nome":"Metano","sin":["methane","gas natural"],"formula":"CH4","smiles":"C","inchikey":"VNWKTOKETHGBQD-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"etano","nome":"Etano","sin":["ethane"],"formula":"C2H6","smiles":"CC","inchikey":"OTMSDBZUPAUEDD-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"propano","nome":"Propano","sin":["propane"],"formula":"C3H8","smiles":"CCC","inchikey":"ATUOYWHBWRKTHZ-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"butano","nome":"Butano","sin":["n-butano","butane"],"formula":"C4H10","smiles":"CCCC","inchikey":"IJDNQMDRQITEOD-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"hexano","nome":"Hexano","sin":["n-hexano","hexane"],"formula":"C6H14","smiles":"CCCCCC","inchikey":"VLKZOEOYAKHREP-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"etileno","nome":"Eteno","sin":["etileno","ethene","ethylene"],"formula":"C2H4","smiles":"C=C","inchikey":"VGGSQFUCUMXWEO-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"acetileno","nome":"Etino","sin":["acetileno","ethyne","acetylene"],"formula":"C2H2","smiles":"C#C","inchikey":"HSFWRNGVRCDJHI-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"ciclohexano","nome":"Ciclohexano","sin":["cyclohexane"],"formula":"C6H12","smiles":"C1CCCCC1","inchikey":"XDTMQSROBMDMFD-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"benzeno","nome":"Benzeno","sin":["benzene"],"formula":"C6H6","smiles":"c1ccccc1","inchikey":"UHOVQNZJYSORNB-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"tolueno","nome":"Tolueno","sin":["metilbenzeno","toluene"],"formula":"C7H8","smiles":"Cc1ccccc1","inchikey":"YXFVVABEGXRONW-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"naftaleno","nome":"Naftaleno","sin":["naphthalene","naftalina"],"formula":"C10H8","smiles":"c1ccc2ccccc2c1","inchikey":"UFWIBTONFRDIAS-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"metanol","nome":"Metanol","sin":["álcool metílico","methanol","metil álcool"],"formula":"CH4O","smiles":"CO","inchikey":"OKKJLVBELUTLKV-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"etanol","nome":"Etanol","sin":["álcool etílico","ethanol","ethyl alcohol","etil álcool"],"formula":"C2H6O","smiles":"CCO","inchikey":"LFQSCWFLJHTTHZ-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"isopropanol","nome":"Isopropanol","sin":["álcool isopropílico","propan-2-ol","2-propanol","isopropyl alcohol"],"formula":"C3H8O","smiles":"CC(C)O","inchikey":"KFZMGEQAYNKOFK-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"glicerol","nome":"Glicerol","sin":["glicerina","propano-1,2,3-triol","glycerol","glycerin"],"formula":"C3H8O3","smiles":"OCC(O)CO","inchikey":"PEDCQBHIVMGVHV-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"etilenoglicol","nome":"Etilenoglicol","sin":["etano-1,2-diol","ethylene glycol"],"formula":"C2H6O2","smiles":"OCCO","inchikey":"LYCAIKOWRPUZTN-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"fenol","nome":"Fenol","sin":["hidroxibenzeno","phenol"],"formula":"C6H6O","smiles":"Oc1ccccc1","inchikey":"ISWSIDIOOBJBQZ-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"eter-dietilico","nome":"Éter dietílico","sin":["éter etílico","etoxietano","dietil éter","diethyl ether","ether"],"formula":"C4H10O","smiles":"CCOCC","inchikey":"RTZKZFJDLAIYFH-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"formaldeido","nome":"Formaldeído","sin":["metanal","formol","formaldehyde","methanal"],"formula":"CH2O","smiles":"C=O","inchikey":"WSFSSNUMVMOOMR-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"acetaldeido","nome":"Acetaldeído","sin":["etanal","acetaldehyde","ethanal"],"formula":"C2H4O","smiles":"CC=O","inchikey":"IKHGUXGNUITLKF-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"acetona","nome":"Acetona","sin":["propanona","propan-2-ona","dimetilcetona","acetone"],"formula":"C3H6O","smiles":"CC(C)=O","inchikey":"CSCPPACGZOOCGX-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"acido-formico","nome":"Ácido fórmico","sin":["ácido metanoico","formic acid"],"formula":"CH2O2","smiles":"OC=O","inchikey":"BDAGIHXWWSANSR-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"acido-acetico","nome":"Ácido acético","sin":["ácido etanoico","acetic acid","ethanoic acid","vinagre"],"formula":"C2H4O2","smiles":"CC(O)=O","inchikey":"QTBSBXVTEAMEQO-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"acido-oxalico","nome":"Ácido oxálico","sin":["ácido etanodioico","oxalic acid"],"formula":"C2H2O4","smiles":"OC(=O)C(O)=O","inchikey":"MUBZPKHOEPUJKR-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"acido-benzoico","nome":"Ácido benzoico","sin":["benzoic acid"],"formula":"C7H6O2","smiles":"OC(=O)c1ccccc1","inchikey":"WPYMKLBDIGXBTP-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"acido-salicilico","nome":"Ácido salicílico","sin":["ácido 2-hidroxibenzoico","salicylic acid"],"formula":"C7H6O3","smiles":"OC(=O)c1ccccc1O","inchikey":"YGSDEFSMJLZEOE-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"acido-citrico","nome":"Ácido cítrico","sin":["citric acid"],"formula":"C6H8O7","smiles":"OC(=O)CC(O)(CC(O)=O)C(O)=O","inchikey":"KRKNYBCHXYNGOX-UHFFFAOYSA-N","cat":["organica","bioquimica"],"verif":"opsin"},
  {"id":"acido-lactico","nome":"Ácido lático","sin":["ácido láctico","ácido 2-hidroxipropanoico","lactic acid"],"formula":"C3H6O3","smiles":"CC(O)C(O)=O","inchikey":"JVTAAEKCZFNVCJ-UHFFFAOYSA-N","cat":["organica","bioquimica"],"verif":"opsin","nota":"Estereoquímica não especificada (mistura racêmica ou forma não indicada)."},
  {"id":"acetato-etila","nome":"Acetato de etila","sin":["etanoato de etila","ethyl acetate"],"formula":"C4H8O2","smiles":"CCOC(C)=O","inchikey":"XEKOWRVHYACXOJ-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"cloroformio","nome":"Clorofórmio","sin":["triclorometano","cloroformio","chloroform"],"formula":"CHCl3","smiles":"ClC(Cl)Cl","inchikey":"HEDRZPFGACZZDS-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"diclorometano","nome":"Diclorometano","sin":["cloreto de metileno","dichloromethane"],"formula":"CH2Cl2","smiles":"ClCCl","inchikey":"YMWUJEATGCHHMB-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"dmso","nome":"Dimetilsulfóxido","sin":["dmso","sulfóxido de dimetila","dimethyl sulfoxide"],"formula":"C2H6OS","smiles":"CS(C)=O","inchikey":"IAZDPXIOMUYVGZ-UHFFFAOYSA-N","cat":["organica","farmacia"],"verif":"opsin"},
  {"id":"ureia","nome":"Ureia","sin":["carbamida","urea"],"formula":"CH4N2O","smiles":"NC(N)=O","inchikey":"XSQUKJJJFZCRTK-UHFFFAOYSA-N","cat":["organica","bioquimica"],"verif":"opsin"},
  {"id":"anilina","nome":"Anilina","sin":["fenilamina","aniline","aminobenzeno"],"formula":"C6H7N","smiles":"Nc1ccccc1","inchikey":"PAYRUJLWNCNPSJ-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"piridina","nome":"Piridina","sin":["pyridine"],"formula":"C5H5N","smiles":"c1ccncc1","inchikey":"JUJWROOIHBZHMG-UHFFFAOYSA-N","cat":["organica"],"verif":"opsin"},
  {"id":"paracetamol","nome":"Paracetamol","sin":["acetaminofeno","acetaminophen","n-(4-hidroxifenil)acetamida"],"formula":"C8H9NO2","smiles":"CC(=O)Nc1ccc(O)cc1","inchikey":"RZVAJINKPMORJF-UHFFFAOYSA-N","cat":["farmacia"],"verif":"opsin"},
  {"id":"aas","nome":"Ácido acetilsalicílico","sin":["aas","aspirina","aspirin","ácido 2-acetoxibenzoico"],"formula":"C9H8O4","smiles":"CC(=O)Oc1ccccc1C(O)=O","inchikey":"BSYNRYMUTXBXSQ-UHFFFAOYSA-N","cat":["farmacia"],"verif":"opsin"},
  {"id":"ibuprofeno","nome":"Ibuprofeno","sin":["ibuprofen"],"formula":"C13H18O2","smiles":"CC(C)Cc1ccc(cc1)C(C)C(O)=O","inchikey":"HEFNNWSXXWATRW-UHFFFAOYSA-N","cat":["farmacia"],"verif":"opsin","nota":"Centro quiral não especificado: estrutura plana (mistura racêmica na maioria dos produtos)."},
  {"id":"cafeina","nome":"Cafeína","sin":["1,3,7-trimetilxantina","caffeine","trimetilxantina"],"formula":"C8H10N4O2","smiles":"Cn1cnc2c1c(=O)n(C)c(=O)n2C","inchikey":"RYYVLZVUVIJVGH-UHFFFAOYSA-N","cat":["farmacia","bioquimica"],"verif":"opsin"},
  {"id":"metformina","nome":"Metformina","sin":["metformin"],"formula":"C4H11N5","smiles":"CN(C)C(=N)N=C(N)N","inchikey":"XZWYZXLIPXDOLR-UHFFFAOYSA-N","cat":["farmacia"],"verif":"opsin"},
  {"id":"atenolol","nome":"Atenolol","sin":[],"formula":"C14H22N2O3","smiles":"CC(C)NCC(O)COc1ccc(CC(N)=O)cc1","inchikey":"METKIMKYRPQLGS-UHFFFAOYSA-N","cat":["farmacia"],"verif":"opsin","nota":"Centro quiral não especificado (racemato)."},
  {"id":"propranolol","nome":"Propranolol","sin":[],"formula":"C16H21NO2","smiles":"CC(C)NCC(O)COc1cccc2ccccc12","inchikey":"AQHHHDLHHXJYJD-UHFFFAOYSA-N","cat":["farmacia"],"verif":"opsin","nota":"Centro quiral não especificado (racemato)."},
  {"id":"diazepam","nome":"Diazepam","sin":[],"formula":"C16H13ClN2O","smiles":"CN1C(=O)CN=C(c2ccccc2)c2cc(Cl)ccc12","inchikey":"AAOVKJBEBIDNHE-UHFFFAOYSA-N","cat":["farmacia"],"verif":"opsin"},
  {"id":"amoxicilina","nome":"Amoxicilina","sin":["amoxicillin"],"formula":"C16H19N3O5S","smiles":"CC1(C)S[C@@H]2[C@H](NC(=O)[C@H](N)c3ccc(O)cc3)C(=O)N2[C@H]1C(O)=O","inchikey":"LSQZJLSUYDQPKJ-NJBDSQKTSA-N","cat":["farmacia"],"verif":"opsin"},
  {"id":"nicotina","nome":"Nicotina","sin":["nicotine"],"formula":"C10H14N2","smiles":"CN1CCC[C@H]1c1cccnc1","inchikey":"SNICXCGAKADSCV-JTQLQIEISA-N","cat":["farmacia"],"verif":"opsin"},
  {"id":"dopamina","nome":"Dopamina","sin":["dopamine"],"formula":"C8H11NO2","smiles":"NCCc1ccc(O)c(O)c1","inchikey":"VYFYYTLLBUKUHU-UHFFFAOYSA-N","cat":["bioquimica","farmacia"],"verif":"opsin"},
  {"id":"serotonina","nome":"Serotonina","sin":["5-hidroxitriptamina","5-ht","serotonin"],"formula":"C10H12N2O","smiles":"NCCc1c[nH]c2ccc(O)cc12","inchikey":"QZAYGJVTTNCVMB-UHFFFAOYSA-N","cat":["bioquimica","farmacia"],"verif":"opsin"},
  {"id":"adrenalina","nome":"Adrenalina","sin":["epinefrina","epinephrine","adrenaline"],"formula":"C9H13NO3","smiles":"CNC[C@H](O)c1ccc(O)c(O)c1","inchikey":"UCTWMZQNUQWSLP-VIFPVBQESA-N","cat":["bioquimica","farmacia"],"verif":"opsin"},
  {"id":"acido-ascorbico","nome":"Ácido ascórbico","sin":["vitamina c","ascorbic acid","l-ácido ascórbico"],"formula":"C6H8O6","smiles":"OC[C@H](O)[C@H]1OC(=O)C(O)=C1O","inchikey":"CIWBSHSKHKDKBQ-JLAZNSOCSA-N","cat":["bioquimica","farmacia"],"verif":"opsin"},
  {"id":"glicose","nome":"Glicose","sin":["d-glicose","glucose","dextrose","d-glicopiranose","glicopiranose"],"formula":"C6H12O6","smiles":"OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O","inchikey":"WQZGKKKJIJFFOK-GASJEMHNSA-N","cat":["bioquimica"],"verif":"opsin","nota":"Forma cíclica (piranose) da D-glicose, anômero não especificado."},
  {"id":"beta-d-glicose","nome":"β-D-glicopiranose","sin":["beta-d-glicose","beta glicose","β-glicose"],"formula":"C6H12O6","smiles":"OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O","inchikey":"WQZGKKKJIJFFOK-VFUOTHLCSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"d-glicose-aberta","nome":"D-glicose (cadeia aberta)","sin":["glicose aberta","aldo-glicose","glicose linear","glicose de cadeia aberta","cadeia aberta da glicose","glicose acíclica"],"formula":"C6H12O6","smiles":"OC[C@@H](O)[C@@H](O)[C@H](O)[C@@H](O)C=O","inchikey":"GZCGUPFRVQAUEE-SLPGGIOYSA-N","cat":["bioquimica"],"verif":"opsin","nota":"Forma aldeídica de cadeia aberta."},
  {"id":"glicina","nome":"Glicina","sin":["glycine","gly"],"formula":"C2H5NO2","smiles":"NCC(O)=O","inchikey":"DHMQDGOQFOQNFH-UHFFFAOYSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"alanina","nome":"L-alanina","sin":["alanina","alanine","l-alanine","ala"],"formula":"C3H7NO2","smiles":"C[C@H](N)C(O)=O","inchikey":"QNAYBMKLOCPYGJ-REOHCLBHSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"serina","nome":"L-serina","sin":["serina","serine","l-serine"],"formula":"C3H7NO3","smiles":"N[C@@H](CO)C(O)=O","inchikey":"MTCFGRXMJLQNBG-REOHCLBHSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"cisteina","nome":"L-cisteína","sin":["cisteína","cysteine","l-cysteine"],"formula":"C3H7NO2S","smiles":"N[C@@H](CS)C(O)=O","inchikey":"XUJNEKJLAYXESH-REOHCLBHSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"fenilalanina","nome":"L-fenilalanina","sin":["fenilalanina","phenylalanine","l-phenylalanine"],"formula":"C9H11NO2","smiles":"N[C@@H](Cc1ccccc1)C(O)=O","inchikey":"COLNVLDHVKWLRT-QMMMGPOBSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"triptofano","nome":"L-triptofano","sin":["triptofano","tryptophan","l-tryptophan"],"formula":"C11H12N2O2","smiles":"N[C@@H](Cc1c[nH]c2ccccc12)C(O)=O","inchikey":"QIVBCDIJIAJPQS-VIFPVBQESA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"acido-palmitico","nome":"Ácido palmítico","sin":["ácido hexadecanoico","palmitic acid"],"formula":"C16H32O2","smiles":"CCCCCCCCCCCCCCCC(O)=O","inchikey":"IPCSVZSSVZVIGE-UHFFFAOYSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"adenina","nome":"Adenina","sin":["adenine"],"formula":"C5H5N5","smiles":"Nc1ncnc2[nH]cnc12","inchikey":"GFFGJBXGBJISGV-UHFFFAOYSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"acido-urico","nome":"Ácido úrico","sin":["uric acid"],"formula":"C5H4N4O3","smiles":"O=c1[nH]c2[nH]c(=O)[nH]c2c(=O)[nH]1","inchikey":"LEHOTFFKMJEONL-UHFFFAOYSA-N","cat":["bioquimica"],"verif":"opsin"},
  {"id":"agua","nome":"Água","sin":["h2o","oxidano","water"],"formula":"H2O","smiles":"O","inchikey":"XLYOFNOQVPJJNP-UHFFFAOYSA-N","cat":["inorganica"],"verif":"opsin"},
  {"id":"peroxido-hidrogenio","nome":"Peróxido de hidrogênio","sin":["água oxigenada","h2o2","hydrogen peroxide","peróxido de hidrogenio"],"formula":"H2O2","smiles":"OO","inchikey":"MHAJPDPJQMAIIY-UHFFFAOYSA-N","cat":["inorganica","farmacia"],"verif":"opsin"},
  {"id":"amonia","nome":"Amônia","sin":["amoníaco","nh3","ammonia","amonia"],"formula":"NH3","smiles":"N","inchikey":"QGZKDVFQNNGYKY-UHFFFAOYSA-N","cat":["inorganica"],"verif":"opsin"},
  {"id":"dioxido-carbono","nome":"Dióxido de carbono","sin":["gás carbônico","co2","carbon dioxide"],"formula":"CO2","smiles":"O=C=O","inchikey":"CURLTUGMZLYLDI-UHFFFAOYSA-N","cat":["inorganica"],"verif":"opsin"},
  {"id":"cloreto-hidrogenio","nome":"Cloreto de hidrogênio","sin":["ácido clorídrico","hcl","hydrogen chloride","hydrochloric acid"],"formula":"HCl","smiles":"Cl","inchikey":"VEXZGXHMUGYJMC-UHFFFAOYSA-N","cat":["inorganica"],"verif":"manual","nota":"O ácido clorídrico é a solução aquosa; o desenho mostra a molécula de HCl."},
  {"id":"acido-sulfurico","nome":"Ácido sulfúrico","sin":["h2so4","sulfuric acid"],"formula":"H2O4S","smiles":"OS(O)(=O)=O","inchikey":"QAOWNCQODCNURD-UHFFFAOYSA-N","cat":["inorganica"],"verif":"opsin"},
  {"id":"acido-nitrico","nome":"Ácido nítrico","sin":["hno3","nitric acid"],"formula":"HNO3","smiles":"O[N+]([O-])=O","inchikey":"GRYLNZFGIOXLOG-UHFFFAOYSA-N","cat":["inorganica"],"verif":"opsin"},
  {"id":"acido-fosforico","nome":"Ácido fosfórico","sin":["h3po4","phosphoric acid"],"formula":"H3O4P","smiles":"OP(O)(O)=O","inchikey":"NBIIXXVUZAFLBC-UHFFFAOYSA-N","cat":["inorganica","bioquimica"],"verif":"opsin"},
  {"id":"cloreto-sodio","nome":"Cloreto de sódio","sin":["sal de cozinha","nacl","sodium chloride","sal comum"],"formula":"NaCl","smiles":"[Na+].[Cl-]","inchikey":"FAPWRFPIFSIZLT-UHFFFAOYSA-M","cat":["inorganica","farmacia"],"verif":"manual","nota":"Composto iônico: desenhado como íons separados."},
  {"id":"cloreto-potassio","nome":"Cloreto de potássio","sin":["kcl","potassium chloride"],"formula":"KCl","smiles":"[K+].[Cl-]","inchikey":"WCUXLLCKKVVCTQ-UHFFFAOYSA-M","cat":["inorganica","farmacia"],"verif":"manual","nota":"Composto iônico: desenhado como íons separados."},
  {"id":"hidroxido-sodio","nome":"Hidróxido de sódio","sin":["soda cáustica","naoh","sodium hydroxide"],"formula":"NaOH","smiles":"[Na+].[OH-]","inchikey":"HEMHJVSKTPXQMS-UHFFFAOYSA-M","cat":["inorganica"],"verif":"manual","nota":"Composto iônico: desenhado como íons separados."},
  {"id":"bicarbonato-sodio","nome":"Bicarbonato de sódio","sin":["hidrogenocarbonato de sódio","nahco3","sodium bicarbonate"],"formula":"CHNaO3","smiles":"[Na+].OC([O-])=O","inchikey":"UIIMBOGNXHQVGW-UHFFFAOYSA-M","cat":["inorganica","farmacia"],"verif":"manual","nota":"Composto iônico: desenhado como íons separados."},
  {"id":"carbonato-calcio","nome":"Carbonato de cálcio","sin":["caco3","calcium carbonate","calcário"],"formula":"CCaO3","smiles":"[Ca+2].[O-]C([O-])=O","inchikey":"VTYYLEPIZMXCLO-UHFFFAOYSA-L","cat":["inorganica","farmacia"],"verif":"manual","nota":"Composto iônico: desenhado como íons separados."},
  {"id":"hidroxido-calcio","nome":"Hidróxido de cálcio","sin":["cal hidratada","caoh2","calcium hydroxide"],"formula":"CaH2O2","smiles":"[Ca+2].[OH-].[OH-]","inchikey":"AXCZMVOFGPJBDE-UHFFFAOYSA-L","cat":["inorganica"],"verif":"manual","nota":"Composto iônico: desenhado como íons separados."},
  {"id":"sulfato-magnesio","nome":"Sulfato de magnésio","sin":["mgso4","sal de epsom","magnesium sulfate"],"formula":"MgO4S","smiles":"[Mg+2].[O-]S([O-])(=O)=O","inchikey":"CSNNHWWHGAXBCP-UHFFFAOYSA-L","cat":["inorganica","farmacia"],"verif":"manual","nota":"Composto iônico: desenhado como íons separados."}
  ];
  root.FarmaQuimicaBase = { versao: '1.0.0', entradas: ENTRADAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaQuimicaBase;
})(typeof window !== 'undefined' ? window : globalThis);
