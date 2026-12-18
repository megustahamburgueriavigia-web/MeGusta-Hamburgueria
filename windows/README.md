# Me Gusta para Windows

Execute MeGusta-Instalar.exe no Windows 10 ou 11. O instalador NSIS cria atalhos para o painel em modo aplicativo no Edge ou Chrome. Se nenhum deles estiver nos caminhos usuais, usa o navegador padrão. Precisa de internet para login e sincronização. A sessão e os dados offline ficam no navegador. Sincronize pedidos e saia da conta antes de desinstalar em Configurações → Aplicativos.

Para compilar na pasta windows use makensis painel.nsi com NSIS 3.11. O executável não possui assinatura Authenticode.
