# Me Gusta • Painel para Android

A versão 1.1 abre o painel dentro do Android System WebView, com sessão independente do navegador. Sincronize baixas antigas no navegador antes de atualizar. Entre novamente com internet. Links de WhatsApp, telefone e mapas podem abrir outros aplicativos. Para impressão por Web Bluetooth use o painel no Chrome.

Para compilar, execute bash android/build.sh com caminhos absolutos nas variáveis BUILD_TOOLS (Android 35), ANDROID_JAR (plataforma 35), ECJ (ecj-3.38.0.jar), KEYSTORE e PASSFILE (arquivo de uma linha). Mantenha o certificado de assinatura e a senha fora do Git. Atualizações do APK precisam da mesma chave e de versionCode maior. Alterações no painel web dispensam uma nova versão do APK.
