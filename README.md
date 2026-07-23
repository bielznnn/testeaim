# Aim Training — Site

Site completo (Vite + React + Tailwind) com a lista de rotinas de aim training e sistema de login com **key + registro de conta + HWID lock**, usando Supabase como back-end.

## Configurando o Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Vá em **SQL Editor** e rode todo o conteúdo do arquivo `supabase/schema.sql` deste projeto.
   Isso cria as tabelas `licenses` e `accounts`, ativa RLS (bloqueando leitura direta) e cria as
   funções `check_hwid_registered`, `validate_key`, `register_account` e `login_account`.
3. Em **Project Settings -> API**, copie a **Project URL** e a **anon public key**.
4. Copie `.env.example` para `.env` na raiz do projeto e preencha:
   ```
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-anon-key-aqui
   ```
   O `.env` nunca é commitado (já está no `.gitignore`).
5. Para gerar keys para distribuir, rode no SQL Editor:
   ```sql
   insert into public.licenses (key_value) values ('AIM-8F2K-91XZ');
   ```

## Como funciona o fluxo de login

- Tela inicial: usuário + senha (login normal).
- Abaixo do botão "Entrar" aparece o botão **"Registrar Key"** — mas **só se este
  dispositivo ainda não tiver uma conta registrada** (verificado via HWID assim que a tela carrega).
- Ao clicar, o usuário informa a key. O back-end confere se ela existe, se ainda não foi usada
  (ou se já pertence a este mesmo dispositivo) e se este dispositivo já não tem outra conta.
- Key validada -> aparece o formulário para escolher usuário e senha. Ao concluir, a key é marcada
  como usada e vinculada ao HWID, a conta é criada com a senha em hash (bcrypt) e o usuário volta
  para a tela inicial de login.
- Se outro dispositivo tentar logar com um usuário/senha que pertence a outro HWID, o login é
  negado com "Acesso não autorizado" mesmo que a senha esteja certa.

### ⚠️ Sobre o "HWID"

Um site em React roda no navegador e **não tem acesso a identificadores reais de hardware**
(isso só existe em aplicativos nativos/desktop). O que este projeto usa é um **fingerprint do
navegador/dispositivo** (GPU, fontes, canvas, timezone, etc.) persistido em `localStorage` —
o mesmo princípio usado por praticamente todo sistema de licença baseado em site. Isso impede
o compartilhamento casual de conta entre pessoas/dispositivos diferentes, mas um usuário técnico
avançado sempre pode tentar limpar dados do navegador para gerar um novo dispositivo. Toda a
validação sensível (key, senha, HWID) acontece no banco via funções do Postgres — nunca só no
front-end — para evitar que alguém manipule o JavaScript do navegador e burle as checagens.

## Como rodar

```bash
npm install
npm run dev
```

Abra o link que aparecer no terminal (normalmente http://localhost:5173).

## Como gerar a versão de produção

```bash
npm run build
```

Os arquivos finais ficam na pasta `dist/`, prontos para subir em qualquer hospedagem estática (Vercel, Netlify, GitHub Pages etc).

## Estrutura
- `src/App.jsx` — componente principal do site (busca, filtros, tabela/cartões de playlists, login)
- `src/lib/supabaseClient.js` — cliente Supabase (usa as variáveis do `.env`)
- `src/lib/fingerprint.js` — geração do "HWID" (fingerprint do navegador)
- `src/main.jsx` — ponto de entrada do React
- `src/index.css` — estilos base + Tailwind
- `supabase/schema.sql` — tabelas, RLS e funções RPC (rode no SQL Editor do Supabase)
- `.env.example` — modelo das variáveis de ambiente necessárias
- `index.html` — HTML raiz
