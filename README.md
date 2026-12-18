# Bingo de Natal

Site de sorteio de bingo para projetar na ceia de Natal. Mostra um globo animado de onde saem as bolas e um painel com todos os números já sorteados, para que todos acompanhem o jogo.

## Como usar

Basta abrir o `index.html` no Chrome ou no Edge. Não precisa instalar nada.

## Cartela

- Grade padrão 5×5, com as colunas B-I-N-G-O.
- Números de 1 a 75, na divisão clássica por coluna:

| Letra | Números | Cor |
|---|---|---|
| B | 1–15 | Vermelho |
| I | 16–30 | Verde |
| N | 31–45 | Dourado |
| G | 46–60 | Azul |
| O | 61–75 | Bordô |

## Visual

- Fundo verde-pinheiro escuro, com neve discreta caindo e detalhes em dourado.
- **Globo:** é de vidro, com as bolas numeradas ainda não sorteadas dentro, sobre uma base dourada.
- **Painel:** as linhas B-I-N-G-O têm 15 números cada. O número sorteado acende na cor da sua letra, e o último sorteado fica com um contorno pulsando.
- **Bolas sorteadas:** a última aparece em destaque e as seis anteriores ficam ao lado. Um contador mostra quantas já saíram, por exemplo "10 / 75".
- Os botões ficam bem apagados para não poluir a projeção e aparecem ao passar o mouse.
- O layout foi pensado para telas 16:9 (projetor), sem rolagem.

## O sorteio

1. As bolas giram e se chocam dentro do globo por cerca de 3,5 segundos, com um som de chocalho.
2. Uma bola sai pela abertura de baixo e cresce até o centro da tela, enquanto o fundo escurece.
3. Toca um sino e uma voz em português anuncia a bola (por exemplo, "I, 28").
4. A bola vai para o espaço "Última bola" e o número acende no painel.

Para o sorteio ser justo, a escolha da bola usa o gerador aleatório do próprio navegador (`crypto.getRandomValues`).

## Teclas

| Tecla | Ação |
|---|---|
| Espaço ou Enter | Sortear |
| Z | Desfazer o último sorteio |
| M | Ligar ou desligar o som |
| V | Ligar ou desligar a voz |
| F | Tela cheia |
| H | Esconder ou mostrar os botões |

O botão "Reiniciar" pede confirmação antes de zerar o jogo.

## Para saber

- O jogo fica salvo no navegador, então recarregar a página (F5) não perde as bolas já sorteadas.
- As fontes vêm da internet. Sem conexão, o site funciona, mas usa fontes comuns do sistema.
- A voz depende das vozes em português instaladas no Windows. Teste antes no computador que vai ligar no projetor.
- Se o sistema estiver com a opção de reduzir animações ativada, a animação fica mais curta e a neve é desligada.

## Arquivos

| Arquivo | Conteúdo |
|---|---|
| `index.html` | Estrutura da página |
| `styles.css` | Visual |
| `app.js` | Globo, sorteio, sons e voz |

## Ideias para os próximos passos

- Uma função para conferir a cartela de quem gritar "Bingo".
- Modos de jogo, como linha, coluna, diagonal ou cartela cheia.
- Ajustar o tempo da animação, as cores ou o tamanho dos elementos para o projetor.
- Mais elementos de Natal, como galhos de pinheiro, luzinhas ou um gorro no globo.
- Música de fundo.
