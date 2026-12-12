
import { useEffect, useState } from "react";
import api from "../services/api";

function Carrinho() {
  const [carrinho, setCarrinho] = useState([]);
  const [formaPagamento, setFormaPagamento] = useState("PIX");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [pedido, setPedido] = useState(null);

  useEffect(() => {
    function carregarCarrinho() {
      const dados = JSON.parse(
        localStorage.getItem("carrinho") || "[]"
      );

      setCarrinho(dados);
    }

    async function carregarUltimoPedido() {
      if (!localStorage.getItem("token")) {
        return;
      }

      try {
        const resposta = await api.get("/pedidos/meus-pedidos");
        const pedidos = resposta.data.pedidos || [];

        const ultimoPedidoConfirmado = pedidos.find(
          (item) =>
            item.statusPagamento === "APROVADO_SIMULADO" &&
            item.statusPedido === "CONFIRMADO"
        );

        if (!ultimoPedidoConfirmado) {
          return;
        }

        const pedidoOcultado = localStorage.getItem(
          "pedidoConfirmadoOcultado"
        );

        if (String(ultimoPedidoConfirmado.id) === pedidoOcultado) {
          return;
        }

        setPedido(ultimoPedidoConfirmado);
        setMensagem("Compra realizada com sucesso!");

        localStorage.setItem(
          "pedidoConfirmado",
          JSON.stringify(ultimoPedidoConfirmado)
        );
      } catch (erro) {
        console.error("Erro ao consultar pedidos:", erro);

        const pedidoSalvo = localStorage.getItem("pedidoConfirmado");

        if (pedidoSalvo) {
          const dadosPedido = JSON.parse(pedidoSalvo);
          const pedidoOcultado = localStorage.getItem(
            "pedidoConfirmadoOcultado"
          );

          if (String(dadosPedido.id) !== pedidoOcultado) {
            setPedido(dadosPedido);
            setMensagem("Compra realizada com sucesso!");
          }
        }
      }
    }

    carregarCarrinho();
    carregarUltimoPedido();

    const intervalo = setInterval(carregarCarrinho, 500);

    return () => clearInterval(intervalo);
  }, []);

  function atualizarQuantidade(id, novaQuantidade) {
    if (novaQuantidade < 1) {
      removerDoCarrinho(id);
      return;
    }

    const novoCarrinho = carrinho.map((produto) =>
      produto.id === id
        ? { ...produto, quantidade: novaQuantidade }
        : produto
    );

    setCarrinho(novoCarrinho);
    localStorage.setItem("carrinho", JSON.stringify(novoCarrinho));
  }

  function removerDoCarrinho(id) {
    const novoCarrinho = carrinho.filter(
      (produto) => produto.id !== id
    );

    setCarrinho(novoCarrinho);
    localStorage.setItem("carrinho", JSON.stringify(novoCarrinho));
  }

  const total = carrinho.reduce(
    (soma, produto) =>
      soma + Number(produto.preco) * produto.quantidade,
    0
  );

  async function finalizarPedido() {
    setErro("");
    setMensagem("");

    if (!carrinho.length) {
      setErro("Seu carrinho está vazio.");
      return;
    }

    if (!localStorage.getItem("token")) {
      setErro("Faça login para finalizar sua compra.");
      return;
    }

    if (
      carrinho.some(
        (produto) =>
          !Number.isInteger(Number(produto.id)) ||
          !Number.isInteger(Number(produto.quantidade)) ||
          Number(produto.quantidade) < 1
      )
    ) {
      setErro(
        "Há produtos sem identificação válida. Atualize o catálogo e adicione-os novamente."
      );
      return;
    }

    setCarregando(true);

    try {
      const respostaPedido = await api.post("/pedidos", {
        formaPagamento,
        itens: carrinho.map((produto) => ({
          produtoId: Number(produto.id),
          quantidade: Number(produto.quantidade),
        })),
      });

      const novoPedido = respostaPedido.data.pedido;

      try {
        const respostaPagamento = await api.post(
          `/pedidos/${novoPedido.id}/pagamento`
        );

        const pedidoConfirmado = respostaPagamento.data.pedido;

        setPedido(pedidoConfirmado);

        localStorage.setItem(
          "pedidoConfirmado",
          JSON.stringify(pedidoConfirmado)
        );

        localStorage.removeItem("pedidoConfirmadoOcultado");

        setMensagem("Compra realizada com sucesso!");

        localStorage.setItem("carrinho", JSON.stringify([]));
        setCarrinho([]);

        window.dispatchEvent(new Event("carrinhoAtualizado"));
      } catch (erroPagamento) {
        setPedido(novoPedido);

        setErro(
          `Pedido nº ${novoPedido.id} criado, mas o pagamento não foi confirmado. ${
            erroPagamento.response?.data?.mensagem ||
            "Tente novamente."
          }`
        );
      }
    } catch (erroPedido) {
      setErro(
        erroPedido.response?.data?.mensagem ||
          "Não foi possível criar o pedido. Verifique sua conexão e tente novamente."
      );
    } finally {
      setCarregando(false);
    }
  }

  function continuarComprando() {
    if (pedido?.id) {
      localStorage.setItem(
        "pedidoConfirmadoOcultado",
        String(pedido.id)
      );
    }

    localStorage.removeItem("pedidoConfirmado");

    setPedido(null);
    setMensagem("");

    document.querySelector(".produtos-intro")?.scrollIntoView({
      behavior: "smooth",
    });
  }

  function nomeFormaPagamento(forma) {
    if (forma === "CARTAO_CREDITO") {
      return "Cartão de crédito";
    }

    if (forma === "PIX") {
      return "PIX";
    }

    if (forma === "DINHEIRO") {
      return "Dinheiro";
    }

    return forma || "Não informado";
  }

  return (
    <main>
      <section className="carrinho">
        <div className="carrinho-container">
          <h1 className="auth-title">Carrinho de compras</h1>

          <p className="carrinho-intro">
            Confira os produtos selecionados antes de finalizar sua compra.
          </p>

          <div className="carrinho-conteudo">
            {carrinho.length === 0 ? (
              <div className="carrinho-vazio">
                <h2>Seu carrinho está vazio</h2>
                <p>Adicione produtos para realizar sua compra.</p>
              </div>
            ) : (
              <div>
                {carrinho.map((produto) => (
                  <div key={produto.id}>
                    <h2>{produto.nome}</h2>

                    <p>
                      Preço unitário: R${" "}
                      {Number(produto.preco)
                        .toFixed(2)
                        .replace(".", ",")}
                    </p>

                    <p>Quantidade: {produto.quantidade}</p>

                    <button
                      type="button"
                      onClick={() =>
                        atualizarQuantidade(
                          produto.id,
                          produto.quantidade - 1
                        )
                      }
                    >
                      −
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        atualizarQuantidade(
                          produto.id,
                          produto.quantidade + 1
                        )
                      }
                    >
                      +
                    </button>

                    <p>
                      Subtotal: R${" "}
                      {(
                        Number(produto.preco) * produto.quantidade
                      )
                        .toFixed(2)
                        .replace(".", ",")}
                    </p>

                    <button
                      type="button"
                      onClick={() => removerDoCarrinho(produto.id)}
                    >
                      Remover
                    </button>
                  </div>
                ))}

                <h2>
                  Total da compra: R${" "}
                  {total.toFixed(2).replace(".", ",")}
                </h2>

                <div className="checkout-pagamento">
                  <h2>Forma de pagamento</h2>

                  <label htmlFor="formaPagamento">
                    Escolha como deseja pagar:
                  </label>

                  <select
                    id="formaPagamento"
                    value={formaPagamento}
                    onChange={(event) =>
                      setFormaPagamento(event.target.value)
                    }
                    disabled={carregando}
                  >
                    <option value="PIX">PIX</option>
                    <option value="CARTAO_CREDITO">
                      Cartão de crédito
                    </option>
                    <option value="DINHEIRO">Dinheiro</option>
                  </select>

                  <button
                    type="button"
                    onClick={finalizarPedido}
                    disabled={carregando}
                  >
                    {carregando
                      ? "Processando compra..."
                      : "Finalizar pedido"}
                  </button>
                </div>
              </div>
            )}

            {erro && (
              <p className="login-erro" role="alert">
                {erro}
              </p>
            )}

            {mensagem && pedido && (
              <div className="pedido-confirmado" role="status">
                <div className="pedido-confirmado-icone">
                  ✓
                </div>

                <h2>Compra realizada com sucesso!</h2>

                <p className="pedido-confirmado-intro">
                  Seu pedido foi registrado e confirmado.
                </p>

                <div className="pedido-confirmado-detalhes">
                  <p>
                    <strong>Número do pedido:</strong> #{pedido.id}
                  </p>

                  <p>
                    <strong>Valor total:</strong>{" "}
                    R${" "}
                    {Number(pedido.total || 0)
                      .toFixed(2)
                      .replace(".", ",")}
                  </p>

                  <p>
                    <strong>Forma de pagamento:</strong>{" "}
                    {nomeFormaPagamento(pedido.formaPagamento)}
                  </p>

                  <p>
                    <strong>Pagamento:</strong>{" "}
                    {pedido.statusPagamento}
                  </p>

                  <p>
                    <strong>Situação:</strong>{" "}
                    {pedido.statusPedido}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={continuarComprando}
                >
                  Continuar comprando
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

export default Carrinho;
