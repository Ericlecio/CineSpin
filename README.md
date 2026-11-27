# CineSpin

> A roleta de filmes e séries do casal

![React](https://img.shields.io/badge/React-19-blue?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue?style=for-the-badge&logo=typescript)
![TailwindCSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC?style=for-the-badge&logo=tailwind-css)
![Firebase](https://img.shields.io/badge/Firebase-Realtime-orange?style=for-the-badge&logo=firebase)
![PWA](https://img.shields.io/badge/PWA-instalável-5A0FC8?style=for-the-badge&logo=pwa)

---

## Sobre o Projeto

O **CineSpin** nasceu daquela clássica dúvida de casal na sexta-feira à noite: _"O que a gente vai assistir?"_.

Cada um monta a sua lista de filmes e séries, e uma roleta interativa sorteia em tempo real o que vai ser assistido. Feito principalmente para **celular**: dá para instalar como app na tela inicial.

---

## Funcionalidades

### 🎰 Roleta
- Roleta própria em SVG: **fatias proporcionais à chance real**, giro longo com suspense, "quase" no final, tick com som e **vibração** a cada fatia, e luzes de letreiro de cinema.
- **Modos de sorteio:** Justo (50% para cada lista), Clássico e Alternado. Opção ⏳ *Esquecidos*: quem está há mais tempo na lista ganha mais chance.
- **Filtros:** duração (até 2h / dia de semana), gênero e "só nos nossos streamings".
- **Revelação estilo cinema** com o backdrop do filme, confete e o pôster surgindo.
- **Veto:** 1 por pessoa por semana.
- **Ingresso Dourado:** 1 por mês (acumulativo), garante o seu filme sem sortear.

### 🍿 Conteúdo
- **Filmes e séries** (busca do TMDB), com acompanhamento de temporada/episódio.
- Ficha completa em painel deslizante: duração, gêneros, classificação, elenco, trailer, onde assistir (destacando **os streamings de vocês**) e títulos parecidos.
- Sugestões: *Em alta na semana* e *Porque vocês amaram X*.
- **Adicionar por link** do IMDb, TMDB ou Letterboxd.
- Avisos de duplicado ("já está na lista dela", "vocês viram em mar/2025").
- **Sagas:** ao marcar um filme de saga como assistido (ex.: *Transformers*), o **dono do filme** recebe a pergunta se quer colocar a **sequência** na lista dele (pulando o que já viram). Se quem marcou foi o par, a pergunta chega no celular do dono.
- **Cada um manda na própria lista:** ninguém adiciona nem remove filmes da lista do outro (garantido também pelas regras do Firestore). Marcar como assistido e o histórico são dos dois.

### 💑 O casal
- **Notas às cegas:** as notas só são reveladas quando os dois avaliam. Comentários de uma linha e emojis.
- **Modo Match:** cada um desliza no próprio celular e, quando os dois curtem o mesmo título, dá *Match!*
- **"Bora assistir hoje?"** O convite chega no celular do par, que responde com 👍 ou 😴. Também dá para agendar e salvar no Google Agenda.
- **Notificações no celular, mesmo com o app fechado**, quando o par adiciona filme, gira a roleta, usa ingresso, veta, dá nota, dá Match ou manda convite (Web Push + Cloudflare Worker, 100% gratuito).

### 📊 Estatísticas
- Placar do bom gosto, concordância do casal, horas de sofá, semanas seguidas.
- Gráficos de títulos por mês, de notas e de gêneros.
- **Conquistas** (🎃 maratona de terror em outubro, 🔥 sequência, 💞 almas gêmeas…).
- **CineSpin Wrapped:** retrospectiva anual em formato de stories, que vira **imagem para compartilhar** (1080×1920).

### 🎨 Visual
- Identidade de cinema: fonte de letreiro, granulação de filme e fundo com o backdrop do último filme.
- **Temas sazonais automáticos:** Festa Junina, Dia dos Namorados, **aniversário de namoro (12/09)** e mêsversário, Halloween, Natal e Ano Novo, com partículas temáticas.
- Tema claro/escuro que segue o sistema.
- Barra de abas embaixo, deslizar entre abas, cards que deslizam (→ assistido, ← remover) e "Desfazer" em tudo.

### 🛠️ Técnico
- **PWA:** instalável, abre offline (cache do Firestore + service worker).
- Transações no Firestore para sorteio, ingresso e veto (sem conflito se os dois agirem ao mesmo tempo).
- **Regras de segurança** do Firestore versionadas em `firestore.rules`.
- **Backup** em JSON pelas configurações, com restauração segura (só recria o que foi apagado).

---

## Desenvolvimento (sem mexer no app de verdade)

`npm run dev` sobe o site **e um banco de testes local** (Firebase Emulator). Nada do que você faz no `localhost` chega ao Firebase real nem manda notificação para o celular do par. Uma faixa amarela "🧪 MODO TESTE" fica sempre visível.

```bash
npm run dev                 # site + banco de testes (deixe rodando)
npm run seed                # em outro terminal: reseta o banco de testes com filmes de exemplo
npm run seed -- backup.json # ...ou com uma cópia dos dados reais (botão "Baixar backup" no app)
```

- Login de teste: botões **"Entrar como…"**, um para cada e-mail de `VITE_ALLOWED_EMAILS`. Abra uma janela anônima para entrar como o outro e testar o lado do casal.
- Painel do banco de testes: http://127.0.0.1:4000/firestore (dá para ver e editar tudo).
- Os dados de teste ficam salvos em `.emulator-data/` entre uma execução e outra. Travou algo testando? `npm run seed` reseta tudo.
- As regras de segurança (`firestore.rules`) também valem no emulador, então você testa as regras antes de publicar.
- Requer Java 11+ instalado.

Só `npm run deploy` (site publicado) usa o Firebase de verdade.

## Configuração

1. Copie `.env.example` para `.env` e preencha as chaves (Firebase, TMDB e `VITE_ALLOWED_EMAILS`).
2. `npm install` e `npm run dev` (veja acima).
3. **Primeiro login:** entre com um dos e-mails autorizados. O app cria o documento `config/access` no Firestore com a lista de e-mails.
4. **Publique as regras de segurança**, pelo Console do Firebase (Firestore → Regras → colar o conteúdo de `firestore.rules`) ou pela CLI:
   ```bash
   npx firebase-tools deploy --only firestore:rules
   ```
   A partir daí, só os e-mails de `config/access` acessam os dados. Para trocar a lista, edite esse documento no Console.
5. Deploy: `npm run deploy` (GitHub Pages).

### Notificações (grátis, sem cartão)

As notificações usam o **Web Push** padrão dos navegadores e um "carteiro" mínimo no **Cloudflare Workers** (plano gratuito: 100 mil requisições/dia). As chaves VAPID já foram geradas: a pública está no `.env` e a privada em `worker/secrets.json` (fora do git).

1. Crie uma conta gratuita em [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) (não pede cartão).
2. No terminal:
   ```bash
   cd worker
   npx wrangler login                     # abre o navegador para autorizar
   npx wrangler deploy                    # publica o worker e mostra a URL
   npx wrangler secret bulk secrets.json  # envia as chaves para o worker
   ```
3. Copie a URL mostrada (algo como `https://cinespin-push.SEU-USUARIO.workers.dev`) para `VITE_PUSH_URL` no `.env` e rode `npm run deploy`.
4. Em **cada celular**: abra o app → sua foto → **Ativar avisos** → **Testar**.
   - Android: funciona no Chrome direto.
   - iPhone (iOS 16.4+): primeiro instale na tela inicial (Compartilhar → Adicionar à Tela de Início) e ative os avisos abrindo por lá.

O worker só aceita pedidos de quem está logado no Firebase com um e-mail autorizado, e as mensagens vão criptografadas de ponta a ponta até o celular.

---

## Tecnologias

- **React 19** + **TypeScript** + **Vite**
- **Tailwind CSS v4**
- **Firebase Auth & Firestore** (cache offline persistente)
- **TMDB API**
- **Lucide React**, **canvas-confetti**

## Estrutura

```
src/
  App.tsx            login, verificação de acesso, layout e navegação
  context.ts         contexto global do app
  hooks/             dados em tempo real, tema, gestos
  lib/               firestore (db.ts), tmdb, estatísticas, temas sazonais, sons/vibração
  components/        roleta, painéis, ficha do filme, notas, convites, Wrapped...
  tabs/              Sorteio, Lista, Match, Histórico, Status
worker/              Cloudflare Worker que envia as notificações push
public/sw.js         service worker (offline + recebe as notificações)
```

---

## Desenvolvedor

Desenvolvido com 💙 por **Ericlecio**.

- [LinkedIn](https://www.linkedin.com/in/ericlecio-thiago/)
- [GitHub](https://github.com/Ericlecio)
