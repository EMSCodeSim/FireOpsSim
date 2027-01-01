(function(){
  const core=document.createElement('script');
  core.src='/site-shell-core.js';
  core.onload=function(){
    if(/\/focus-drills(?:\.html)?\/?$/.test(location.pathname)){
      const depth=document.createElement('script');
      depth.src='/js/focus-drill-depth.js';
      depth.defer=true;
      document.head.appendChild(depth);
    }
  };
  document.head.appendChild(core);
})();

// The standalone kit and shared public layout use the same guarded tracker.
(function(){
  const analytics=document.createElement('script');
  analytics.src='/business-kit-analytics.js';
  analytics.defer=true;
  document.head.appendChild(analytics);
})();
