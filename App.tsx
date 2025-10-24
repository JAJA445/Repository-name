import React, { useState, useCallback } from 'react';
import { generateSpeech, generateImage } from './services/geminiService';
import { PrebuiltVoice } from './types';
import { decode, decodeAudioData, createWavBlob, createMp3Blob, mixAudio } from './utils/audioUtils';
import { LoadingSpinner, PlayIcon, DownloadIcon, VolumeIcon, MusicIcon } from './components/Icons';

const voiceDisplayMap: { [key: string]: PrebuiltVoice } = {
  'ANA': PrebuiltVoice.KORE,
  'PEDRO': PrebuiltVoice.CHARON,
  'JÚNIOR': PrebuiltVoice.ORUS,
  'ADRIANA': PrebuiltVoice.AOEDE,
  'RONALDO': PrebuiltVoice.ENCELAUS,
  'VITOR': PrebuiltVoice.SADACHBIA,
};

const App: React.FC = () => {
  const [text, setText] = useState<string>('Olá! Bem-vindo ao Gerador de Locução. Escreva algo aqui e eu lerei para você.');
  const [selectedVoice, setSelectedVoice] = useState<PrebuiltVoice>(PrebuiltVoice.KORE);
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isPreviewing, setIsPreviewing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [imageData, setImageData] = useState<string | null>(null);

  const playAudio = useCallback(async (buffer: AudioBuffer | null) => {
    if (!buffer) return;
    try {
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const source = audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(audioContext.destination);
      source.start();
    } catch (err) {
      setError('Não foi possível reproduzir o áudio.');
      console.error('Playback error:', err);
    }
  }, []);

  const handleGenerateContent = useCallback(async () => {
    if (!text.trim()) {
      setError('Por favor, insira um texto para gerar o conteúdo.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setAudioBuffer(null);
    setImageData(null);

    // Regex to remove a wide range of emojis
    const emojiRegex = /(?:[\u2700-\u27bf]|(?:\ud83c[\udde6-\uddff]){2}|[\ud800-\udbff][\udc00-\udfff]|[\u0023-\u0039]\ufe0f?\u20e3|\u3299|\u3297|\u303d|\u3030|\u24c2|\ud83c[\udd70-\udd71]|\ud83c[\udd7e-\udd7f]|\ud83c\udd8e|\ud83c[\udd91-\udd9a]|\ud83c[\udde6-\uddff]|\ud83c[\ude01-\ude02]|\ud83c\ude1a|\ud83c\ude2f|\ud83c[\ude32-\ude3a]|\ud83c[\ude50-\ude51]|\u203c|\u2049|[\u25aa-\u25ab]|\u25b6|\u25c0|[\u25fb-\u25fe]|\u00a9|\u00ae|\u2122|\u2139|\ud83c\udc04|[\u2600-\u26ff]|\u2b05|\u2b06|\u2b07|\u2b1b|\u2b1c|\u2b50|\u2b55|\u231a|\u231b|\u2328|\u23cf|[\u23e9-\u23f3]|[\u23f8-\u23fa]|\ud83c\udccf|\u2934|\u2935|[\u2190-\u21ff])/g;
    const cleanedText = text.replace(emojiRegex, '').trim();

    if (!cleanedText) {
      setError('O texto contém apenas emojis ou está vazio. Por favor, insira um texto válido.');
      setIsLoading(false);
      return;
    }

    try {
      const [base64Audio, base64Image] = await Promise.all([
        generateSpeech(cleanedText, selectedVoice),
        generateImage(cleanedText)
      ]);
      
      setImageData(base64Image);

      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      const decodedVoiceBytes = decode(base64Audio);
      const voiceBuffer = await decodeAudioData(decodedVoiceBytes, audioContext, 24000, 1);

      if (musicFile) {
        const musicArrayBuffer = await musicFile.arrayBuffer();
        const musicBuffer = await audioContext.decodeAudioData(musicArrayBuffer);
        const mixedBuffer = await mixAudio(voiceBuffer, musicBuffer);
        setAudioBuffer(mixedBuffer);
      } else {
        setAudioBuffer(voiceBuffer);
      }
    } catch (err) {
      const errorMessage = (err instanceof Error) ? err.message : 'Ocorreu um erro desconhecido.';
      setError(`Ocorreu um erro ao gerar o conteúdo: ${errorMessage}`);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [text, selectedVoice, musicFile]);

  const handlePreviewVoice = useCallback(async () => {
    setIsPreviewing(true);
    setError(null);
    try {
      const sampleText = "Olá, esta é uma demonstração da minha voz.";
      const base64Audio = await generateSpeech(sampleText, selectedVoice);
      
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      const decodedBytes = decode(base64Audio);
      const buffer = await decodeAudioData(decodedBytes, audioContext, 24000, 1);
      await playAudio(buffer);

    } catch (err) {
      setError('Não foi possível carregar a pré-visualização da voz.');
      console.error(err);
    } finally {
      setIsPreviewing(false);
    }
  }, [selectedVoice, playAudio]);
  
  const handleDownloadAudio = useCallback(async (format: 'wav' | 'mp3') => {
    if (!audioBuffer) return;
    try {
        const blob = format === 'wav' ? createWavBlob(audioBuffer) : await createMp3Blob(audioBuffer);
        const fileExtension = format;
        
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `locucao_gerada.${fileExtension}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (err) {
        setError(`Não foi possível preparar o áudio para download como .${format}.`);
        console.error('Download error:', err);
    }
  }, [audioBuffer]);

  const handleDownloadImage = useCallback(() => {
    if (!imageData) return;
    const link = document.createElement('a');
    link.href = `data:image/jpeg;base64,${imageData}`;
    link.download = 'anuncio_gerado.jpg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [imageData]);
  
  const handleMusicFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setMusicFile(file);
    }
  };


  return (
    <div className="min-h-screen bg-sky-100 flex flex-col items-center justify-center p-4 font-sans">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-xl p-6 md:p-8 space-y-6">
        <header className="text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-sky-600">
            Gerador de Locução
          </h1>
          <p className="text-gray-500 mt-2">Crie narrações profissionais com IA.</p>
        </header>

        <main className="space-y-4">
          <div>
            <label htmlFor="text-input" className="block text-lg font-medium text-gray-700 mb-2">
              1. Texto para Converter
            </label>
            <textarea
              id="text-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Digite o texto aqui..."
              className="w-full h-40 p-4 border border-gray-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition duration-200 resize-none"
              disabled={isLoading}
            />
          </div>

          <div>
            <label htmlFor="voice-select" className="block text-lg font-medium text-gray-700 mb-2">
              2. Selecione uma Voz
            </label>
            <div className="flex items-center gap-2">
              <select
                id="voice-select"
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value as PrebuiltVoice)}
                className="flex-grow w-full p-3 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition duration-200 appearance-none"
                style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.5em 1.5em' }}
                disabled={isLoading || isPreviewing}
              >
                {Object.entries(voiceDisplayMap).map(([displayName, voiceValue]) => (
                  <option key={voiceValue} value={voiceValue}>{displayName}</option>
                ))}
              </select>
              <button
                onClick={handlePreviewVoice}
                disabled={isLoading || isPreviewing}
                className="p-3 bg-gray-200 hover:bg-gray-300 rounded-lg transition-colors disabled:bg-gray-100 disabled:cursor-not-allowed"
                aria-label="Ouvir prévia da voz"
              >
                {isPreviewing ? <LoadingSpinner /> : <VolumeIcon />}
              </button>
            </div>
          </div>
          
          <div>
            <label htmlFor="music-input" className="block text-lg font-medium text-gray-700 mb-2">
              3. Adicionar Música de Fundo (Opcional)
            </label>
            <div className="flex items-center gap-2 p-3 border border-gray-300 rounded-lg">
                <MusicIcon />
                <span className="text-gray-500 flex-grow">{musicFile ? musicFile.name : 'Nenhum arquivo selecionado'}</span>
                <label className="cursor-pointer bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded-lg transition-colors">
                    Escolher Arquivo
                    <input type="file" id="music-input" accept="audio/*" className="hidden" onChange={handleMusicFileChange} disabled={isLoading}/>
                </label>
            </div>
          </div>

          {error && <p className="text-red-500 text-center">{error}</p>}
          
          <div className="pt-2">
            <button
              onClick={handleGenerateContent}
              disabled={isLoading}
              className="w-full bg-sky-500 hover:bg-sky-600 text-white font-bold py-4 px-4 rounded-lg flex items-center justify-center transition-all duration-300 ease-in-out transform hover:scale-105 disabled:bg-sky-300 disabled:cursor-not-allowed disabled:scale-100"
            >
              {isLoading ? (
                <>
                  <LoadingSpinner />
                  Gerando Conteúdo...
                </>
              ) : (
                <>
                  <i className="fas fa-magic mr-2"></i>
                  Gerar Áudio e Imagem
                </>
              )}
            </button>
          </div>

          {audioBuffer && imageData && !isLoading && (
            <div className="border-t pt-6 mt-6 space-y-6 animate-fade-in">
              <h3 className="text-2xl font-bold text-gray-800 text-center">Seu Conteúdo Foi Gerado!</h3>
              
              <div className="space-y-2">
                <h4 className="text-lg font-semibold text-gray-700 text-center">Áudio {musicFile ? '(com música)' : ''}</h4>
                <div className="flex flex-col sm:flex-row gap-4">
                   <button
                    onClick={() => playAudio(audioBuffer)}
                    className="flex-1 bg-green-500 hover:bg-green-600 text-white font-bold py-3 px-4 rounded-lg flex items-center justify-center transition-colors duration-200"
                  >
                    <PlayIcon />
                    Ouvir
                  </button>
                  <button
                    onClick={() => handleDownloadAudio('wav')}
                    className="flex-1 bg-gray-700 hover:bg-gray-800 text-white font-bold py-3 px-4 rounded-lg flex items-center justify-center transition-colors duration-200"
                  >
                    <DownloadIcon />
                    Baixar .wav
                  </button>
                  <button
                    onClick={() => handleDownloadAudio('mp3')}
                    className="flex-1 bg-blue-700 hover:bg-blue-800 text-white font-bold py-3 px-4 rounded-lg flex items-center justify-center transition-colors duration-200"
                  >
                    <DownloadIcon />
                    Baixar .mp3
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-lg font-semibold text-gray-700 text-center">Anúncio para Redes Sociais (600x600)</h4>
                <div className="flex flex-col items-center gap-4">
                  <img
                    src={`data:image/jpeg;base64,${imageData}`}
                    alt="Anúncio gerado por IA"
                    className="rounded-lg shadow-md w-full max-w-xs sm:max-w-sm aspect-square object-cover"
                  />
                  <button
                    onClick={handleDownloadImage}
                    className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 px-6 rounded-lg flex items-center justify-center transition-colors duration-200"
                  >
                    <DownloadIcon />
                    Baixar Imagem
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default App;