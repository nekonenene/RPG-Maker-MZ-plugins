// --------------------------------------------------------------------------
//
// drawing_prelude.js
//
// Copyright (c) 2026 hatonekoe
// This software is released under the MIT License.
// https://opensource.org/license/mit
//
// --------------------------------------------------------------------------
//
// mz_core_env.cjs の stubDrawing で使う、描画の土台（PIXI、Bitmap、core の Window）の代用品
// vm のコンテキスト内で、コアスクリプトより先に実行する
//
// - 大きさ、座標、開閉、カーソル位置の計算はコアの Window と同じにする
// - 描画は Bitmap の calls に記録するだけにする。描いたときの色や不透明度は残らない
// - __mzVerifyRecorder は mz_core_env.cjs が渡す stubs.recorder
// - トップレベルで定義する名前は function 宣言か var で書く。const や class はコンテキストのプロパティにならず、
//   mz_core_env.cjs の継承元の確認で見つからないため

/* global __mzVerifyRecorder, Point, Rectangle */
/* eslint-disable no-var, no-unused-vars */

var PIXI = {
  Container: function() {},

  // Sprite 系のクラスを読み込めるようにするだけで、new で初期化はできない（env.instance で作る）
  Sprite: function() {},

  Point: function(x, y) {
    this.x = x || 0;
    this.y = y || 0;
  },

  Rectangle: function(x, y, width, height) {
    this.x = x || 0;
    this.y = y || 0;
    this.width = width || 0;
    this.height = height || 0;
  },
};

PIXI.Point.prototype.set = function(x = 0, y = x) {
  this.x = x;
  this.y = y;
};

PIXI.Rectangle.prototype.contains = function(x, y) {
  if (this.width <= 0 || this.height <= 0) {
    return false;
  }

  return x >= this.x && x < this.x + this.width && y >= this.y && y < this.y + this.height;
};

// Window_Base.baseTextRect などが使う
PIXI.Rectangle.prototype.pad = function(paddingX = 0, paddingY = paddingX) {
  this.x -= paddingX;
  this.y -= paddingY;
  this.width += paddingX * 2;
  this.height += paddingY * 2;

  return this;
};

// Window_Selectable.refreshCursorForAll が使う
PIXI.Rectangle.prototype.enlarge = function(rectangle) {
  const left = Math.min(this.x, rectangle.x);
  const right = Math.max(this.x + this.width, rectangle.x + rectangle.width);
  const top = Math.min(this.y, rectangle.y);
  const bottom = Math.max(this.y + this.height, rectangle.y + rectangle.height);

  this.x = left;
  this.width = right - left;
  this.y = top;
  this.height = bottom - top;

  return this;
};

// PIXI の clone と同じく、呼び出し元と同じ型（コアの Rectangle）を返す
PIXI.Rectangle.prototype.clone = function() {
  return new Rectangle(this.x, this.y, this.width, this.height);
};

PIXI.Rectangle.prototype.copyFrom = function(rectangle) {
  this.x = rectangle.x;
  this.y = rectangle.y;
  this.width = rectangle.width;
  this.height = rectangle.height;

  return this;
};

//-----------------------------------------------------------------------------
// Bitmap

function Bitmap(width, height) {
  this.width = Math.max(width || 0, 1);
  this.height = Math.max(height || 0, 1);

  this.fontFace = 'sans-serif';
  this.fontSize = 16;
  this.fontBold = false;
  this.fontItalic = false;
  this.textColor = '#ffffff';
  this.outlineColor = 'rgba(0, 0, 0, 0.5)';
  this.outlineWidth = 3;

  this.paintOpacity = 255;
  this.smooth = true;

  this.calls = [];

  // コアの Bitmap.blt などが globalAlpha を読んで戻すため、値を持たせる
  this.context = __mzVerifyRecorder({ globalAlpha: 1 });
  this.baseTexture = __mzVerifyRecorder({});
}

for (const name of [
  'blt', 'clear', 'clearRect', 'fillRect', 'fillAll',
  'gradientFillRect', 'strokeRect', 'drawCircle', 'drawText', 'resize',
]) {
  Bitmap.prototype[name] = function(...args) {
    this.calls.push([name, ...args]);
  };
}

Bitmap.prototype.measureTextWidth = function(text) {
  // 文字幅は概算。フォントによる違いは確かめられない
  return String(text).length * this.fontSize;
};

Bitmap.prototype.isReady = function() {
  return true;
};

Bitmap.prototype.isError = function() {
  return false;
};

Bitmap.prototype.addLoadListener = function(listener) {
  listener(this);
};

Bitmap.prototype.destroy = function() {};

//-----------------------------------------------------------------------------
// Window

function Window() {
  this.initialize(...arguments);
}

Window.prototype = Object.create(PIXI.Container.prototype);
Window.prototype.constructor = Window;

// コアの Window.prototype.initialize と同じ位置で空行を入れている。スプライトの部品は作らない
Window.prototype.initialize = function() {
  this.x = 0;
  this.y = 0;
  this.visible = true;
  this.children = [];

  this.windowskin = null;
  this._width = 0;
  this._height = 0;
  this._cursorRect = new Rectangle();
  this._openness = 255;
  this._animationCount = 0;

  this._padding = 12;
  this._margin = 4;
  this._colorTone = [0, 0, 0, 0];
  this._innerChildren = [];

  this.contents = null;
  this.contentsBack = null;
  this._opacity = 255;
  this._backOpacity = 255;
  this._contentsOpacity = 255;

  this.origin = new Point();
  this.active = true;
  this.frameVisible = true;
  this.cursorVisible = true;
  this.downArrowVisible = false;
  this.upArrowVisible = false;
  this.pause = false;
};

for (const name of ['width', 'height', 'padding', 'margin']) {
  Object.defineProperty(Window.prototype, name, {
    get: function() {
      return this['_' + name];
    },
    set: function(value) {
      this['_' + name] = value;
    },
    configurable: true,
  });
}

// コアと同じく 0〜255 に収める
for (const name of ['openness', 'opacity', 'backOpacity', 'contentsOpacity']) {
  Object.defineProperty(Window.prototype, name, {
    get: function() {
      return this['_' + name];
    },
    set: function(value) {
      this['_' + name] = value.clamp(0, 255);
    },
    configurable: true,
  });
}

Object.defineProperty(Window.prototype, 'innerWidth', {
  get: function() {
    return Math.max(0, this._width - this._padding * 2);
  },
  configurable: true,
});

Object.defineProperty(Window.prototype, 'innerHeight', {
  get: function() {
    return Math.max(0, this._height - this._padding * 2);
  },
  configurable: true,
});

Object.defineProperty(Window.prototype, 'innerRect', {
  get: function() {
    return new Rectangle(this._padding, this._padding, this.innerWidth, this.innerHeight);
  },
  configurable: true,
});

// 親（ウィンドウレイヤー）が画面の左上にあって拡大縮小しないものとみなし、画面座標をウィンドウ内の座標に直す
Object.defineProperty(Window.prototype, 'worldTransform', {
  get: function() {
    return { applyInverse: (point) => new Point(point.x - this.x, point.y - this.y) };
  },
  configurable: true,
});

Window.prototype.update = function() {
  if (this.active) {
    this._animationCount++;
  }

  for (const child of this.children) {
    if (child.update) {
      child.update();
    }
  }
};

Window.prototype.move = function(x, y, width, height) {
  this.x = x || 0;
  this.y = y || 0;
  this._width = width || 0;
  this._height = height || 0;
};

Window.prototype.isOpen = function() {
  return this._openness >= 255;
};

Window.prototype.isClosed = function() {
  return this._openness <= 0;
};

Window.prototype.setCursorRect = function(x, y, width, height) {
  this._cursorRect.x = Math.floor(x || 0);
  this._cursorRect.y = Math.floor(y || 0);
  this._cursorRect.width = Math.floor(width || 0);
  this._cursorRect.height = Math.floor(height || 0);
};

Window.prototype.moveCursorBy = function(x, y) {
  this._cursorRect.x += x;
  this._cursorRect.y += y;
};

Window.prototype.moveInnerChildrenBy = function(x, y) {
  for (const child of this._innerChildren) {
    child.x += x;
    child.y += y;
  }
};

Window.prototype.setTone = function(r, g, b) {
  this._colorTone = [r, g, b, 0];
};

Window.prototype.addChild = function(child) {
  this.children.push(child);

  return child;
};

// コアは窓枠の直後に差し込むが、並び順は再現しない（update を呼ぶ順だけが変わる）
Window.prototype.addChildToBack = Window.prototype.addChild;

Window.prototype.addInnerChild = function(child) {
  this._innerChildren.push(child);

  return child;
};

Window.prototype.removeChild = function(child) {
  this.children = this.children.filter((item) => item !== child);

  return child;
};

Window.prototype.destroy = function() {};
