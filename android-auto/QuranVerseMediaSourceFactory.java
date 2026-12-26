package app.quranmubarak.reader.auto;

import androidx.media3.common.MediaItem;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.drm.DrmSessionManagerProvider;
import androidx.media3.exoplayer.source.*;
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy;
import java.util.function.Function;
import java.util.function.ToLongFunction;

/** One queue item per ayah: Quran first, optional recorded translation second. */
@UnstableApi
final class QuranVerseMediaSourceFactory implements MediaSource.Factory {
  private final MediaSource.Factory base;
  private final Function<MediaItem,String> translation;
  private final ToLongFunction<MediaItem> quranDuration,translationDuration;
  QuranVerseMediaSourceFactory(MediaSource.Factory base,Function<MediaItem,String> translation){this(base,translation,item->60000,item->60000);}
  QuranVerseMediaSourceFactory(MediaSource.Factory base,Function<MediaItem,String> translation,ToLongFunction<MediaItem> quranDuration,ToLongFunction<MediaItem> translationDuration){this.base=base;this.translation=translation;this.quranDuration=quranDuration;this.translationDuration=translationDuration;}
  @Override public MediaSource.Factory setDrmSessionManagerProvider(DrmSessionManagerProvider p){base.setDrmSessionManagerProvider(p);return this;}
  @Override public MediaSource.Factory setLoadErrorHandlingPolicy(LoadErrorHandlingPolicy p){base.setLoadErrorHandlingPolicy(p);return this;}
  @Override public int[] getSupportedTypes(){return base.getSupportedTypes();}
  static boolean separateOpening(String reciter,int surah){
    // These two Tanzil recordings already include it in ayah one.
    return surah!=1 && surah!=9 && !reciter.equals("parhizgar") && !reciter.equals("tanzil-ajamy");
  }
  @Override public MediaSource createMediaSource(MediaItem item){
    String uri=translation.apply(item);
    String[] parts=item.mediaId.split("/");
    boolean opening=parts.length==4&&parts[0].equals("v")&&parts[3].equals("1")&&separateOpening(parts[1],Integer.parseInt(parts[2]))&&item.localConfiguration!=null;
    if(uri==null&&!opening)return base.createMediaSource(item);
    ConcatenatingMediaSource2.Builder sequence=new ConcatenatingMediaSource2.Builder().setMediaItem(item).setMediaSourceFactory(base);
    if(opening){
      String source=item.localConfiguration.uri.toString();
      String chapter=source.substring(0,source.lastIndexOf('/')+1)+String.format(java.util.Locale.ROOT,"%03d",Integer.parseInt(parts[2]));
      MediaItem basmalah=item.buildUpon().setMediaId(item.mediaId+"#opening").setUri(chapter+"000.mp3").build();
      sequence.add(basmalah,6000);
    }
    sequence.add(item,Math.max(1,quranDuration.applyAsLong(item)));
    if(uri==null)return sequence.build();
    MediaItem translated=item.buildUpon().setMediaId(item.mediaId+"#translation").setUri(uri).build();
    return sequence.add(translated,Math.max(1,translationDuration.applyAsLong(item))).build();
  }
}
