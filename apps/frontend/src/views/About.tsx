import { ArrowLeftIcon, ChevronRightIcon, MoonIcon, SunIcon } from "@heroicons/react/24/outline";
import { useDashboard } from "../shell-context";
import { useSnapshotStore } from "../state";
import { TrainGlyph } from "../components/TrainGlyph";
export function About() {
  const { go, back } = useDashboard(),
    { theme, toggleTheme } = useSnapshotStore();
  return (
    <article>
      <div className="title">
        <button aria-label="Voltar" onClick={back}>
          <ArrowLeftIcon className="ic" />
        </button>
        <h1>Sobre os dados</h1>
      </div>
      <h2>Onde está o comboio?</h2>
      <p>
        Estimamos a posição a partir das previsões do Metro de Lisboa. O trajeto entre estações é
        aproximado. A seta indica o sentido da viagem.
      </p>
      <div className="sample">
        <TrainGlyph size={32} line="verde" />
        Sentido Cais do Sodré
      </div>
      <h2>Quando chega?</h2>
      <p>
        Os tempos estão em minutos e segundos. Toca num tempo associado a um comboio para o seguir.
        A pausa só afeta o movimento. Os tempos expiram após 30 segundos sem atualização.
      </p>
      <h2>E se as fontes divergirem?</h2>
      <p>
        Mostramos o que o Metro publicou em cada canal, em hora de Lisboa. Suspendemos as previsões
        da linha em conflito até haver confirmação. Um traço indica que falta uma previsão válida.
      </p>
      <button className="item" onClick={() => go("/notices/sources")}>
        Fontes e atualização
        <ChevronRightIcon className="ic" />
      </button>
      <button className="item" onClick={toggleTheme}>
        Ativar modo {theme === "light" ? "escuro" : "claro"}
        {theme === "light" ? <MoonIcon className="ic" /> : <SunIcon className="ic" />}
      </button>
      <p>
        Metro Motion · Projeto independente
        <br />
        As favoritas e as recentes ficam neste dispositivo.
      </p>
      <a className="external" href="https://www.metrolisboa.pt/" target="_blank" rel="noreferrer">
        Site oficial do Metro ↗
      </a>
    </article>
  );
}
