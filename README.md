# Me Gusta Hamburgueria

Use Node 24 e execute `npm ci`, `npm run lint` e `npm run build`.
A pasta dist contém o site para hospedagem na raiz de um domínio HTTPS.

- Clientes usam /cardapio/ e podem receber os parâmetros table ou track.
- A equipe usa /painel/ e entra com sua conta.
- No Android, abra o endereço desejado no Chrome e escolha Instalar aplicativo. No iPhone, abra no Safari e use Compartilhar → Adicionar à Tela de Início.
- O cardápio, o login e o despacho de pedidos exigem internet. O entregador pode registrar a baixa offline conforme descrito abaixo.

## Antes de publicar

As regras originais de firestore.rules permitem acesso público irrestrito. Não as implante. Valide a autenticação e as permissões no servidor, inclusive o acesso individual aos pedidos. A separação de URLs e a sessão no navegador não protegem o banco de dados. Use um ambiente de teste separado para validar pedidos e pagamentos.

## Painel com Supabase

Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (chave publicável) no ambiente de build. O aplicativo exige essas variáveis e não usa contas de demonstração. A função staff-access valida o token no Supabase Auth e exige megusta_role master antes de executar qualquer alteração. A chave administrativa fica apenas no servidor.

No painel, entre com megusta e a senha da conta principal. Em Acessos, use Novo Usuário para criar um funcionário. O login aceita de 3 a 32 caracteres, começa com letra ou número e permite hífen e sublinhado. A senha exige no mínimo 10 caracteres e no máximo 72 bytes. A conta da equipe usa um identificador interno sem caixa postal. O administrador redefine senhas em Editar e deixa o campo vazio para manter a senha atual. Após uma mudança de função, entre novamente para atualizar a tela.

## Impressão e via do cliente

Use o botão Balcão no painel. O aceite altera apenas um pedido ainda Novo. O dispositivo que confirmou o aceite inicia a impressão. Conecte a impressora em Impressora. Sem impressão direta, confirme na janela do navegador. Em caso de falha, use a reimpressão da esteira. A via fica em Meus Pedidos no navegador de origem e é atualizada a cada cinco segundos com a tela ativa.

Configure em Supabase → Edge Functions → Secrets, exclusivamente no servidor.

- MERCADO_PAGO_ACCESS_TOKEN da conta recebedora com Pix habilitado. O código dinâmico de pedidos individuais usa o e-mail do pagador e o valor gravado no banco. Sem configuração ou e-mail não há cobrança automática. Confira o titular e o valor no Mercado Pago antes de dar baixa. A entrega com token preserva o estado de pagamento. Não há conciliação automática.
- Para atualizar a função order-copy, inclua _shared/mercadoPago.ts. A função verifica a sessão e o perfil de Balcão ou administrador antes de emitir qualquer cobrança. Rode node tests/receipt.cjs e node tests/print-order.cjs para simular os provedores e a impressão.
- WHATSAPP_ACCESS_TOKEN com permissão whatsapp_business_messaging e WHATSAPP_PHONE_NUMBER_ID do número da Meta.
- WHATSAPP_TEMPLATE opcional. O padrão é megusta_pedido_aceito. Cadastre um modelo de utilidade pt_BR na Meta com cinco parâmetros posicionais no corpo, sem cabeçalho variável. Exemplo de texto abaixo.

> Me Gusta • Pedido confirmado {{1}}. Itens e entrega {{2}}. Total {{3}}. Pagamento {{4}}. Pix Copia e Cola {{5}}. Obrigado pela preferência!

A função order-copy usa o valor salvo, gera o Pix para pedidos Pix pendentes e envia a mensagem se houver autorização e telefone. Uma mensagem aceita pela Meta não comprova entrega. O recebimento é conferido manualmente na conta recebedora. A função registra uma tentativa por pedido. Se falhar, confira o provedor antes de qualquer reenvio manual. Antes de abrir a loja, valide um pedido controlado com a impressora, o banco e o WhatsApp reais.

## Compatibilidade

Abra /cardapio/ ou /painel/ por HTTPS em um navegador atualizado. É preciso ter internet e permitir o armazenamento local para acompanhar pedidos. No iPhone e iPad, abra cada endereço no Safari, toque em Compartilhar e escolha Adicionar à Tela de Início. No Android, Windows, macOS e Linux, use o menu de instalação do navegador quando disponível. O acesso pelo navegador funciona sem instalar.

A impressão direta depende das permissões do aparelho, da impressora e do suporte do navegador a Bluetooth ou porta serial. Na ausência desses recursos, o sistema tenta a janela de impressão. Faça uma impressão de teste no dispositivo do balcão antes de abrir a loja.

## Concorrência e recuperação

O cardápio recebe eventos de catálogo e abertura pelo Supabase Realtime. A consulta de segurança ocorre a cada 30 a 38 segundos, com nova consulta ao retornar à aba. O servidor valida a abertura da loja e os preços ao receber o pedido. A aba de acompanhamento consulta pedidos ativos a cada 5 a 7 segundos. As consultas são suspensas em abas ocultas e usam intervalos progressivos após falha. Cada tela do balcão mostra inicialmente até 25 cartões por fila. O painel carrega o histórico em páginas de 500 registros e depois agrupa mudanças por ID.

### Controle de pedidos no Balcão

Administradores e atendentes podem ligar ou desligar os pedidos online. O banco confirma a mudança e bloqueia novos envios quando fechado. Pedidos anteriores continuam disponíveis. A migração 20261220120000_order_concurrency.sql adiciona menu_snapshot e IDs de 14 dígitos. Valide impressoras e relatórios com ambos os formatos.

A proteção de reenvio no banco depende da migração e do mesmo identificador de tentativa. O formulário preserva o identificador enquanto permanecer montado e o conteúdo não mudar. Uma nova aba, recarga ou edição pode iniciar outra tentativa. Se o envio não for confirmado, confira o pedido antes de repetir. O fluxo de consolidação de mesa existente ainda faz gravações separadas.

### Testes sem produção

- Com PostgreSQL 17 em um cluster descartável vazio, porta 5432, socket privado em /tmp, wal_level=logical e max_connections de pelo menos 110, execute `node tests/load-local.cjs /tmp/diretorio-do-socket` com o pacote pg disponível. O teste cria papéis e dados sintéticos e simula funções do Auth. Nunca use o banco da loja.
- Com Playwright para Python e Chromium instalados, sirva dist com `python -m http.server 4184 --bind 127.0.0.1 -d dist` e rode `python tests/menu-load.py`. Execute também `python tests/realtime.py` para validar o painel e o cardápio juntos. As respostas de rede são simuladas.
- O limite operacional depende do plano, recursos do banco, latência, tamanho do histórico e dispositivos. Monitore conexões, erros 429 e 5xx, latência e atrasos do Realtime antes de ampliar o tráfego.

## Consumo por mesa

Em Balcão → Mesas, abra a mesa ocupada para conferir os pedidos ativos e lançar uma nova comanda no Cardápio Visual. O aceite de um pedido digital e o lançamento manual imprimem apenas aquela comanda. A solicitação de conta pelo QR exige um pedido ativo daquele navegador. O atendente também pode fechar diretamente, após verificar o recebimento. Se houver pedido novo, aceite ou cancele antes de fechar. A conta é liquidada por uma forma de pagamento. Em dinheiro, informe o valor recebido.

Aplique a migração 20261221120000_table_checkout.sql antes de atualizar os painéis. Para testes, execute tests/table-local.cjs em outro cluster vazio seguindo as instruções de concorrência. Execute python tests/table-ui.py com a versão compilada na porta 4184 para simular o atendimento móvel.

## Entregas sem conexão

Abra o painel online e aguarde os pedidos aparecerem na Área do Entregador. Envie o token ao cliente pelo WhatsApp no despacho. A exibição em Meus Pedidos exige a migração opcional de entregas. O Balcão também vê o código na coluna Concluídos / Em Trânsito. Ao entregar e conferir o pagamento, toque em Finalizar Entrega (Token). A baixa inclui o pagamento e preserva o horário de Belém.

Mantenha a aba aberta. A versão compilada guarda a interface e permite recarregar a mesma aba com a rota da sessão do entregador por até 12 horas. O aparelho precisa permitir armazenamento local. Use um aparelho protegido, pois os pedidos ativos e a sessão ficam na aba. Sair apaga os dados da rota. As baixas pendentes guardam apenas o identificador do entregador e do pedido, token, horário e estado do envio. Não limpe os dados do navegador antes de sincronizar.

Sem rede, o registro fica pendente neste aparelho. O aplicativo tenta novamente ao recuperar conexão ou foco. Se fechar, entre com a mesma conta no mesmo navegador e endereço. Confira a confirmação do servidor antes de encerrar o turno. Se o pedido tiver sido cancelado ou reatribuído, acerte a divergência com o balcão. O código offline é uma conferência operacional, não uma prova independente de identidade ou de pagamento.

Enquanto confirm_delivery estiver ausente, o aplicativo usa a política vigente de atualização atribuída, com filtros de pedido, entregador, status e token. A migração opcional 20261223120000_delivery_confirmation.sql substitui essa política pela função de confirmação. Atualize os aparelhos antes de ativá-la. Execute tests/delivery-local.cjs em cluster descartável vazio e python tests/delivery-ui.py na versão compilada servida em 127.0.0.1:4184.
No aceite de Delivery, o aplicativo calcula o código com o identificador do pedido e o segredo do aparelho comprador. O acompanhamento do cliente usa o mesmo cálculo quando o banco omite o código. Pedidos manuais recebem código aleatório. A via do WhatsApp depende de consentimento, configuração e modelo aprovado. Sem a migração opcional a exigência do código fica no aplicativo e pode ser contornada por acesso direto autorizado à API.

## Entregas e sessão na versão 2.1

Aplique supabase/optional/20261224120000_delivery_payment.sql depois de 20261223120000_delivery_confirmation.sql. A confirmação pelo token registra pagamento e entrega na mesma transação. Confira o crédito ou receba antes de digitar o código. A baixa é operacional e não consulta o banco recebedor. O balcão pode marcar um Pix já recebido. O entregador vê a cobrança existente ou um QR Pix estático com chave da loja e total preenchido. Sem rede, confira com a loja se o cliente já pagou.

O cliente pode cancelar no aparelho de origem até o despacho ou a conclusão. O balcão também pode cancelar em trânsito. Estornos são manuais. Pedidos encerrados saem da tela do cliente. Recarregar a mesma aba mantém a sessão válida. Em aparelho compartilhado, use Sair.

## Mesa por QR • 2.2

Aplique supabase/optional/20261225120000_table_service.sql após as migrações anteriores. Em /cardapio/?table=01, cada envio gera um pedido separado. O balcão aceita e imprime cada rodada. Pronto indica Em mesa até o fechamento. O cliente vê os pedidos deste navegador e o balcão vê a soma de todos os pedidos da mesa. As notificações aparecem no cardápio aberto. Após solicitar a conta, desfaça a solicitação para adicionar itens. O cliente pode cancelar antes de Pronto. Depois, o balcão confere o cancelamento. Teste com python3 tests/table-client.py servindo dist na porta 4194.
