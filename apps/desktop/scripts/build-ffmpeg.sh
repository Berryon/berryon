set -euo pipefail

jobs=$1
prefix="$PWD/prefix"
link_flags=(--enable-pthreads)
if [[ "$OSTYPE" == darwin* ]]; then
  export MACOSX_DEPLOYMENT_TARGET=12.0
elif [[ "${MSYSTEM:-}" == UCRT64 ]]; then
  prefix=$(cygpath -m "$prefix")
  link_flags=(--extra-ldflags=-static --disable-pthreads --enable-w32threads)
fi

export LC_ALL=C SOURCE_DATE_EPOCH=0
unset CFLAGS CPPFLAGS CXXFLAGS LDFLAGS PKG_CONFIG_PATH
export PKG_CONFIG_LIBDIR="$prefix/lib/pkgconfig"

cmake -G Ninja -S zlib -B build-zlib -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_INSTALL_PREFIX="$prefix" -DCMAKE_INSTALL_LIBDIR=lib \
  -DZLIB_BUILD_SHARED=OFF -DZLIB_BUILD_TESTING=OFF
cmake --build build-zlib --parallel "$jobs" --target install
if [[ -f "$prefix/lib/libzs.a" ]]; then
  mv "$prefix/lib/libzs.a" "$prefix/lib/libz.a"
fi

meson setup build-dav1d dav1d --prefix="$prefix" --libdir=lib --buildtype=release \
  --default-library=static --wrap-mode=nodownload -Denable_tools=false -Denable_tests=false
ninja -C build-dav1d -j "$jobs" install

cd ffmpeg
./configure --disable-autodetect --disable-everything --disable-network \
  --disable-doc --disable-debug --disable-avdevice --disable-ffplay \
  --disable-shared --enable-static --enable-small --pkg-config-flags=--static \
  --enable-zlib --enable-libdav1d --enable-protocol=file \
  --enable-demuxer=mov,matroska --enable-parser=h264,hevc,vp8,vp9,av1,aac,mpegaudio,opus,vorbis \
  --enable-decoder=h264,hevc,vp8,vp9,libdav1d,aac,mp3,opus,vorbis,flac,pcm_s16le \
  --enable-filter=scale,fps,tile \
  --enable-encoder=png,mjpeg --enable-muxer=image2 "${link_flags[@]}"
make -j "$jobs"
