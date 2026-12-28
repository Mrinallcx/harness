// The source and model lists mirror what scira.ai shows. None of them are connected.
import { AiBrain01Icon, Airplane01Icon, BankIcon, Bitcoin01Icon, Briefcase01Icon, Building03Icon, ChartHistogramIcon, ChartLineData01Icon, FootballIcon, Github01Icon, Globe02Icon, Mortarboard02Icon, NewTwitterIcon, PodcastIcon, RedditIcon, ShoppingBag01Icon, SourceCodeIcon, SpotifyIcon, YoutubeIcon } from "@hugeicons/core-free-icons";
import type { AgentId } from "./agents";

export const SOURCES = [
  { name: "Web", icon: Globe02Icon }, { name: "X", icon: NewTwitterIcon }, { name: "Stocks", icon: ChartLineData01Icon, agent: "stocks" },
  { name: "Code", icon: SourceCodeIcon }, { name: "Academic", icon: Mortarboard02Icon }, { name: "Reddit", icon: RedditIcon },
  { name: "GitHub", icon: Github01Icon }, { name: "Crypto", icon: Bitcoin01Icon, agent: "crypto" }, { name: "Prediction", icon: ChartHistogramIcon },
  { name: "YouTube", icon: YoutubeIcon }, { name: "Spotify", icon: SpotifyIcon }, { name: "Sports", icon: FootballIcon },
  { name: "AI Models", icon: AiBrain01Icon }, { name: "Shopping", icon: ShoppingBag01Icon, agent: "shopping" }, { name: "Travel", icon: Airplane01Icon, agent: "flight" },
  { name: "Companies", icon: Building03Icon }, { name: "Jobs", icon: Briefcase01Icon }, { name: "Government", icon: BankIcon }, { name: "Podcasts", icon: PodcastIcon },
] as const;

export const agentFor = (selected: string[]): AgentId | undefined => {
  for (const source of SOURCES) if ("agent" in source && selected.includes(source.name)) return source.agent;
  return undefined;
};
export const sourceFor = (agent: AgentId) => SOURCES.find((s) => "agent" in s && s.agent === agent)?.name ?? "Web";

export const MODELS = [
  { name: "Qwen 3.5 4B", maker: "Qwen", note: "Runs on this computer through egin" },
  { name: "Ling 3.1 Flash", maker: "InclusionAI", note: "InclusionAI's fast reasoning LLM" },
  { name: "Ministral 3 8B", maker: "Mistral", note: "Mistral's mini-model 8B multi-modal LLM" },
  { name: "Devstral 2", maker: "Mistral", note: "Mistral's coding-focused LLM" },
  { name: "Mistral Large 4", maker: "Mistral", note: "Mistral's latest flagship multi-modal reasoning LLM" },
  { name: "Muse Spark 1.3", maker: "Meta", note: "Meta's newest long-context reasoning model" },
  { name: "DeepSeek v4.1 Flash", maker: "DeepSeek", note: "DeepSeek's latest fast multi-modal reasoning model" },
  { name: "Command A Thinking", maker: "Cohere", note: "Cohere's advanced command LLM with thinking" },
];
