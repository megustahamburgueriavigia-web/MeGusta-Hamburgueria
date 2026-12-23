# Me Gusta • Painel Android 2.7 (teste interno)

O arquivo em download/ é da versão 2.6 e foi sinalizado pelo Microsoft Defender. Não instale ou distribua enquanto a análise estiver pendente. A versão 2.7 contém o mesmo assets/access.js. A verificação da assinatura não determina se o aplicativo é seguro.

Requisitos de teste em Android 8 ou superior incluem o Android System WebView atualizado. Sincronize entregas pendentes na versão antiga antes de atualizar. A versão 2 usa armazenamento local separado do site e requer novo login com internet. O painel híbrido abre HTML, CSS e JavaScript do pacote no WebView. Mudanças de interface exigem nova versão do APK. Dados e autenticação continuam no Supabase. O cardápio e os links externos permanecem separados. A impressão de comandas usa a janela de impressão do Android e requer um serviço compatível.

Para compilar rode npm run build na raiz e bash android/build.sh com caminhos absolutos em BUILD_TOOLS (35), ANDROID_JAR (plataforma 36), ECJ (3.38), BUNDLETOOL (1.18.3), KEYSTORE e PASSFILE. Use Java 21, alias painel e mantenha as chaves fora do Git. Mantenha os pacotes gerados fora do repositório. O pacote de validação AAB não é necessário para instalação direta.

O teste python tests/android-ui.py abre o conteúdo empacotado em Chromium com um servidor simulado. Não substitui testes em Android.
