{ pkgs }: {
  deps = [
    pkgs.nodejs_22
    pkgs.ffmpeg
    pkgs.zip
    pkgs.unzip
    pkgs.fontconfig
    pkgs.dejavu_fonts
  ];
}
