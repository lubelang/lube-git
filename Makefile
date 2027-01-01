# Lube Git (lgit) - 100% GitHub Desktop clone written from scratch in Lube + pure C99 plugin
VERSION  := 0.1.2
LUBE_DIR ?= /Volumes/1tb_External/dev/lube
LUBE      = $(LUBE_DIR)/lube$(EXE)
CC       ?= cc
CFLAGS   ?= -O2 -std=c99 -Wall -Wextra -Wno-unused-parameter

APP_BUNDLE ?= /Applications/Lube Git.app
LSREGISTER := /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
REQ_PLUGINS := fs net sys lgit_os

UNAME := $(shell uname -s 2>/dev/null)
ARCH  := $(shell uname -m 2>/dev/null)
EXE   :=
ifeq ($(UNAME),Darwin)
  CFLAGS       += -fblocks
  PLUGIN_EXT   := .dylib
  PLUGIN_FLAGS := -dynamiclib -Wl,-undefined,dynamic_lookup
  OS_LIBS      := -framework AppKit -framework WebKit -framework Foundation
else ifneq (,$(filter MINGW% MSYS% CYGWIN%,$(UNAME)))
  EXE          := .exe
  PLUGIN_EXT   := .dll
  PLUGIN_FLAGS := -shared -static-libgcc
  OS_LIBS      :=
else
  PLUGIN_EXT   := .so
  PLUGIN_FLAGS := -shared -fPIC
  OS_LIBS      := -lpthread -lm
endif

.PHONY: all plugin sync-plugins build app dist install uninstall hot clean

all: plugin sync-plugins build

plugins:
	mkdir -p plugins

sync-plugins: | plugins
	@for name in fs net sys; do \
		if [ -f "$(LUBE_DIR)/plugins/$${name}$(PLUGIN_EXT)" ]; then \
			cp -f "$(LUBE_DIR)/plugins/$${name}$(PLUGIN_EXT)" plugins/; \
		fi; \
	done

plugin: plugins/lgit_os$(PLUGIN_EXT)

plugins/lgit_os$(PLUGIN_EXT): src/c/lgit_os.c | plugins
	$(CC) $(CFLAGS) $(PLUGIN_FLAGS) -I$(LUBE_DIR)/src -o $@ $< $(OS_LIBS)

build: plugin sync-plugins
	rm -rf .build_plugins && mkdir -p .build_plugins
	cp -f plugins/*$(PLUGIN_EXT) .build_plugins/
	rm -f plugins/lgit_os$(PLUGIN_EXT)
	LUBE_PLUGINS=".build_plugins" LUBE_SRC="$(LUBE_DIR)/src" $(LUBE) --build --small src/main.lube -o lgit$(EXE)
	cp -f .build_plugins/lgit_os$(PLUGIN_EXT) plugins/
	rm -rf .build_plugins
	chmod +x lgit$(EXE)

app: build
ifeq ($(UNAME),Darwin)
	rm -rf "$(APP_BUNDLE)"
	mkdir -p "$(APP_BUNDLE)/Contents/MacOS"
	mkdir -p "$(APP_BUNDLE)/Contents/lib/lube/plugins"
	mkdir -p "$(APP_BUNDLE)/Contents/Resources/app/bin"
	cp -f lgit "$(APP_BUNDLE)/Contents/MacOS/LubeGit"
	chmod +x "$(APP_BUNDLE)/Contents/MacOS/LubeGit"
	@for name in $(REQ_PLUGINS); do \
		cp -f "plugins/$${name}$(PLUGIN_EXT)" "$(APP_BUNDLE)/Contents/lib/lube/plugins/"; \
	done
	if [ -f resources/LubeGit.icns ]; then cp -f resources/LubeGit.icns "$(APP_BUNDLE)/Contents/Resources/LubeGit.icns"; fi
	rsync -a --delete ui "$(APP_BUNDLE)/Contents/Resources/app/"
	if [ -d resources ]; then rsync -a --delete --exclude='*.icns' resources "$(APP_BUNDLE)/Contents/Resources/app/" && ln -sf ../../LubeGit.icns "$(APP_BUNDLE)/Contents/Resources/app/resources/LubeGit.icns"; fi
	@printf '%s\n' \
		'#!/bin/sh' \
		'set -e' \
		'SELF="$$0"' \
		'if [ -L "$$SELF" ]; then SELF="$$(readlink "$$SELF")"; fi' \
		'BIN_DIR="$$(CDPATH= cd -- "$$(dirname -- "$$SELF")" && pwd)"' \
		'APP_RES="$$(CDPATH= cd -- "$$BIN_DIR/.." && pwd)"' \
		'APP_BIN="$$(CDPATH= cd -- "$$APP_RES/../../MacOS" && pwd)/LubeGit"' \
		'if [ -z "$$LGIT_HOME_APP" ]; then' \
		'  export LGIT_HOME_APP="$$APP_RES"' \
		'fi' \
		'SYNC=0' \
		'for arg in "$$@"; do' \
		'  case "$$arg" in' \
		'    -v|--version|-h|--help|-s|--status|--dev|--hot|--web)' \
		'      SYNC=1 ;;' \
		'  esac' \
		'done' \
		'if [ "$$SYNC" = "1" ]; then' \
		'  exec "$$APP_BIN" "$$@"' \
		'fi' \
		'nohup "$$APP_BIN" "$$@" </dev/null >/dev/null 2>&1 &' \
		'exit 0' \
		> "$(APP_BUNDLE)/Contents/Resources/app/bin/lgit"
	chmod +x "$(APP_BUNDLE)/Contents/Resources/app/bin/lgit"
	@printf '%s\n' \
		'<?xml version="1.0" encoding="UTF-8"?>' \
		'<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">' \
		'<plist version="1.0">' \
		'<dict>' \
		'  <key>CFBundleDevelopmentRegion</key><string>en</string>' \
		'  <key>CFBundleDisplayName</key><string>Lube Git</string>' \
		'  <key>CFBundleName</key><string>Lube Git</string>' \
		'  <key>CFBundleExecutable</key><string>LubeGit</string>' \
		'  <key>CFBundleIconFile</key><string>LubeGit</string>' \
		'  <key>CFBundleIdentifier</key><string>dev.lube.git</string>' \
		'  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>' \
		'  <key>CFBundlePackageType</key><string>APPL</string>' \
		'  <key>CFBundleShortVersionString</key><string>$(VERSION)</string>' \
		'  <key>CFBundleVersion</key><string>$(VERSION)</string>' \
		'  <key>LSMinimumSystemVersion</key><string>12.0</string>' \
		'  <key>NSHighResolutionCapable</key><true/>' \
		'  <key>NSSupportsAutomaticGraphicsSwitching</key><true/>' \
		'  <key>NSRemovableVolumesUsageDescription</key><string>Lube Git accesses Git repositories stored on external and removable volumes.</string>' \
		'  <key>NSNetworkVolumesUsageDescription</key><string>Lube Git accesses Git repositories stored on network volumes.</string>' \
		'  <key>NSDesktopFolderUsageDescription</key><string>Lube Git accesses Git repositories on your Desktop.</string>' \
		'  <key>NSDocumentsFolderUsageDescription</key><string>Lube Git accesses Git repositories in your Documents folder.</string>' \
		'  <key>NSDownloadsFolderUsageDescription</key><string>Lube Git accesses Git repositories in your Downloads folder.</string>' \
		'  <key>CFBundleDocumentTypes</key>' \
		'  <array>' \
		'    <dict>' \
		'      <key>CFBundleTypeName</key><string>Git Repository Folder</string>' \
		'      <key>CFBundleTypeRole</key><string>Viewer</string>' \
		'      <key>LSHandlerRank</key><string>Alternate</string>' \
		'      <key>LSItemContentTypes</key>' \
		'      <array>' \
		'        <string>public.folder</string>' \
		'        <string>public.directory</string>' \
		'      </array>' \
		'    </dict>' \
		'  </array>' \
		'  <key>CFBundleURLTypes</key>' \
		'  <array>' \
		'    <dict>' \
		'      <key>CFBundleURLName</key><string>Lube Git URL</string>' \
		'      <key>CFBundleURLSchemes</key><array><string>lgit</string></array>' \
		'    </dict>' \
		'  </array>' \
		'</dict>' \
		'</plist>' \
		> "$(APP_BUNDLE)/Contents/Info.plist"
	@codesign --force --sign - "$(APP_BUNDLE)/Contents/lib/lube/plugins/"*$(PLUGIN_EXT)
	@codesign --force --deep --sign - --identifier dev.lube.git "$(APP_BUNDLE)"
	touch "$(APP_BUNDLE)"
	@if [ -x "$(LSREGISTER)" ]; then "$(LSREGISTER)" -f "$(APP_BUNDLE)" >/dev/null 2>&1 || true; fi
endif

install: build app
	@mkdir -p "$(HOME)/.local/bin"
	ln -sf "$(APP_BUNDLE)/Contents/Resources/app/bin/lgit" "$(HOME)/.local/bin/lgit"
	@if [ -d "$(HOME)/.lube/bin" ] && [ -w "$(HOME)/.lube/bin" ]; then \
		ln -sf "$(APP_BUNDLE)/Contents/Resources/app/bin/lgit" "$(HOME)/.lube/bin/lgit"; \
		echo "Installed lgit -> $(HOME)/.lube/bin/lgit"; \
	fi
	@if [ -d "/opt/homebrew/bin" ] && [ -w "/opt/homebrew/bin" ]; then \
		ln -sf "$(APP_BUNDLE)/Contents/Resources/app/bin/lgit" "/opt/homebrew/bin/lgit"; \
		echo "Installed lgit -> /opt/homebrew/bin/lgit"; \
	fi
	@echo "Installed lgit -> $(HOME)/.local/bin/lgit"
	@echo "Installed macOS app -> $(APP_BUNDLE)"

dist: app
	mkdir -p dist
	rm -rf /tmp/lgit_dmg_stage /tmp/lgit_tar_stage
	mkdir -p /tmp/lgit_dmg_stage "/tmp/lgit_tar_stage/lgit-$(VERSION)-macos-$(ARCH)/plugins"
	cp -R "$(APP_BUNDLE)" /tmp/lgit_dmg_stage/
	ln -s /Applications /tmp/lgit_dmg_stage/Applications
	hdiutil create -volname "Lube Git" -srcfolder /tmp/lgit_dmg_stage -ov -format UDZO "dist/LubeGit-$(VERSION)-macos-$(ARCH).dmg" >/dev/null
	cp -f lgit "/tmp/lgit_tar_stage/lgit-$(VERSION)-macos-$(ARCH)/"
	@for name in $(REQ_PLUGINS); do \
		cp -f "plugins/$${name}$(PLUGIN_EXT)" "/tmp/lgit_tar_stage/lgit-$(VERSION)-macos-$(ARCH)/plugins/"; \
	done
	cp -R ui resources README.md "/tmp/lgit_tar_stage/lgit-$(VERSION)-macos-$(ARCH)/"
	tar -C /tmp/lgit_tar_stage -czf "dist/lgit-$(VERSION)-macos-$(ARCH).tar.gz" "lgit-$(VERSION)-macos-$(ARCH)"
	cd dist && shasum -a 256 "LubeGit-$(VERSION)-macos-$(ARCH).dmg" "lgit-$(VERSION)-macos-$(ARCH).tar.gz" > SHA256SUMS.txt
	rm -rf /tmp/lgit_dmg_stage /tmp/lgit_tar_stage

uninstall:
	rm -f "/opt/homebrew/bin/lgit" "$(HOME)/.local/bin/lgit" "$(HOME)/.lube/bin/lgit"
	rm -rf "$(APP_BUNDLE)"

hot: plugin sync-plugins
	LUBE_PLUGINS="$(CURDIR)/plugins:$(LUBE_DIR)/plugins" $(LUBE) --hot src/main.lube --dev

clean:
	rm -rf plugins/*$(PLUGIN_EXT) lgit dist
