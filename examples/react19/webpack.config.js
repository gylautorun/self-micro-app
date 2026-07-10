const path = require('path')
const HtmlWebpackPlugin = require('html-webpack-plugin')

const port = 3003

module.exports = {
  entry: path.resolve(__dirname, 'src/index.jsx'),
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'react19.[contenthash:8].js',
    publicPath: `http://localhost:${port}/`,
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.jsx?$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', { targets: 'defaults' }],
              ['@babel/preset-react', { runtime: 'automatic' }],
            ],
          },
        },
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
    ],
  },
  resolve: { extensions: ['.js', '.jsx'] },
  plugins: [
    new HtmlWebpackPlugin({
      template: path.resolve(__dirname, 'public/index.html'),
    }),
  ],
  devServer: {
    port,
    host: '0.0.0.0',
    hot: false,
    liveReload: false,
    historyApiFallback: true,
    headers: { 'Access-Control-Allow-Origin': '*' },
  },
}
